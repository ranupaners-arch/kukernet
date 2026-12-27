import { normalizeTrustedOrigin } from "@kukernet/server";
import { db } from "@kukernet/server/db";
import { ssoProvider, user } from "@kukernet/server/db/schema";
import { ssoProviderBodySchema } from "@kukernet/server/db/schema/sso";
import {
	getOrganizationOwnerId,
	requestToHeaders,
} from "@kukernet/server/index";
import { auth } from "@kukernet/server/lib/auth";
import { invalidateTrustedOriginsCache } from "@kukernet/server/services/admin";
import { getWebServerSettings } from "@kukernet/server/services/web-server-settings";
import { TRPCError } from "@trpc/server";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import {
	adminProcedure,
	createTRPCRouter,
	publicProcedure,
	requireSensitiveVerification,
} from "@/server/api/trpc";

const PUBLIC_COLUMNS = {
	id: true,
	providerId: true,
	issuer: true,
	domain: true,
	oidcConfig: true,
	samlConfig: true,
	organizationId: true,
} as const;

const SUCCESS = { success: true } as const;

const providerIdInput = z.object({ providerId: z.string().min(1) });
const originInput = z.object({ origin: z.string().min(1) });

const inOrg = (providerId: string, organizationId: string) =>
	and(
		eq(ssoProvider.providerId, providerId),
		eq(ssoProvider.organizationId, organizationId),
	);

const sameOrigin = (a: string, b: string) =>
	a.toLowerCase() === b.toLowerCase();

/** The `domain` column stores a comma separated list. */
const splitDomains = (stored: string) =>
	stored.split(",").map((d) => d.trim().toLowerCase());

/** Throws when any requested domain is already claimed by one of `others`. */
const assertDomainsFree = (
	requested: string[],
	others: { domain: string }[],
) => {
	const claimed = new Set(others.flatMap((p) => splitDomains(p.domain)));
	const clash = requested.find((d) => claimed.has(d));
	if (clash) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: `Domain ${clash} is already registered for another provider`,
		});
	}
};

/** Trusted origins live on the organization owner's user row. */
const loadOwnerOrigins = async (organizationId: string) => {
	const ownerId = await getOrganizationOwnerId(organizationId);
	if (!ownerId) return { ownerId: null, origins: [] as string[] };
	const row = await db.query.user.findFirst({
		where: eq(user.id, ownerId),
		columns: { trustedOrigins: true },
	});
	return { ownerId, origins: row?.trustedOrigins ?? [] };
};

const editOwnerOrigins = async (
	organizationId: string,
	edit: (current: string[]) => string[] | null,
) => {
	const { ownerId, origins } = await loadOwnerOrigins(organizationId);
	if (!ownerId) {
		throw new TRPCError({
			code: "INTERNAL_SERVER_ERROR",
			message: "Organization owner not found",
		});
	}
	const next = edit(origins);
	if (next === null) return SUCCESS; // nothing to change
	await db
		.update(user)
		.set({ trustedOrigins: next })
		.where(eq(user.id, ownerId));
	invalidateTrustedOriginsCache();
	return SUCCESS;
};

export const ssoRouter = createTRPCRouter({
	showSignInWithSSO: publicProcedure.query(async () => true),

	enforceSSO: publicProcedure.query(async () => {
		const settings = await getWebServerSettings();
		return settings?.enforceSSO ?? false;
	}),

	listProviders: adminProcedure.query(({ ctx }) =>
		db.query.ssoProvider.findMany({
			where: eq(ssoProvider.organizationId, ctx.session.activeOrganizationId),
			columns: PUBLIC_COLUMNS,
			orderBy: [asc(ssoProvider.createdAt)],
		}),
	),

	one: adminProcedure.input(providerIdInput).query(async ({ ctx, input }) => {
		const found = await db.query.ssoProvider.findFirst({
			where: inOrg(input.providerId, ctx.session.activeOrganizationId),
			columns: PUBLIC_COLUMNS,
		});
		if (!found) {
			throw new TRPCError({
				code: "NOT_FOUND",
				message:
					"SSO provider not found or you do not have permission to access it",
			});
		}
		return found;
	}),

	register: adminProcedure
		.use(requireSensitiveVerification)
		.input(ssoProviderBodySchema)
		.mutation(async ({ ctx, input }) => {
			// Domains are unique across the whole instance, not only this organization.
			const everyProvider = await db.query.ssoProvider.findMany({
				columns: { domain: true },
			});
			assertDomainsFree(input.domains, everyProvider);

			await auth.registerSSOProvider({
				body: {
					...input,
					organizationId: ctx.session.activeOrganizationId,
					domain: input.domains.join(","),
				},
				headers: requestToHeaders(ctx.req),
			});
			return SUCCESS;
		}),

	update: adminProcedure
		.use(requireSensitiveVerification)
		.input(ssoProviderBodySchema)
		.mutation(async ({ ctx, input }) => {
			const orgId = ctx.session.activeOrganizationId;
			const current = await db.query.ssoProvider.findFirst({
				where: inOrg(input.providerId, orgId),
				columns: { id: true, issuer: true, userId: true },
			});
			if (!current) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message:
						"SSO provider not found or you do not have permission to update it",
				});
			}

			// The plugin authorizes updates through the provider's owner.
			if (current.userId !== ctx.session.userId) {
				await db
					.update(ssoProvider)
					.set({ userId: ctx.session.userId })
					.where(eq(ssoProvider.id, current.id));
			}

			const siblings = await db.query.ssoProvider.findMany({
				where: eq(ssoProvider.organizationId, orgId),
				columns: { providerId: true, domain: true },
			});
			assertDomainsFree(
				input.domains,
				siblings.filter((p) => p.providerId !== input.providerId),
			);

			// A new issuer must already be a trusted origin.
			if (
				normalizeTrustedOrigin(current.issuer) !==
				normalizeTrustedOrigin(input.issuer)
			) {
				const { ownerId, origins } = await loadOwnerOrigins(orgId);
				if (!ownerId) {
					throw new TRPCError({
						code: "INTERNAL_SERVER_ERROR",
						message: "Organization owner not found",
					});
				}
				const wanted = normalizeTrustedOrigin(input.issuer);
				if (!origins.some((o) => sameOrigin(o, wanted))) {
					throw new TRPCError({
						code: "BAD_REQUEST",
						message:
							"The new Issuer URL is not in the organization's trusted origins list. Please add it in Manage origins before saving.",
					});
				}
			}

			await auth.updateSSOProvider({
				params: { providerId: input.providerId },
				body: {
					providerId: input.providerId,
					issuer: input.issuer,
					domain: input.domains.join(","),
					...(input.oidcConfig != null && { oidcConfig: input.oidcConfig }),
					...(input.samlConfig != null && { samlConfig: input.samlConfig }),
				},
				headers: requestToHeaders(ctx.req),
			});
			return SUCCESS;
		}),

	deleteProvider: adminProcedure
		.use(requireSensitiveVerification)
		.input(providerIdInput)
		.mutation(async ({ ctx, input }) => {
			const removed = await db
				.delete(ssoProvider)
				.where(inOrg(input.providerId, ctx.session.activeOrganizationId))
				.returning({ id: ssoProvider.id });
			if (removed.length === 0) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message:
						"SSO provider not found or you do not have permission to delete it",
				});
			}
			return SUCCESS;
		}),

	getTrustedOrigins: adminProcedure.query(
		async ({ ctx }) =>
			(await loadOwnerOrigins(ctx.session.activeOrganizationId)).origins,
	),

	addTrustedOrigin: adminProcedure
		.use(requireSensitiveVerification)
		.input(originInput)
		.mutation(({ ctx, input }) => {
			const origin = normalizeTrustedOrigin(input.origin);
			return editOwnerOrigins(ctx.session.activeOrganizationId, (list) =>
				list.some((o) => sameOrigin(o, origin)) ? null : [...list, origin],
			);
		}),

	removeTrustedOrigin: adminProcedure
		.use(requireSensitiveVerification)
		.input(originInput)
		.mutation(({ ctx, input }) => {
			const origin = normalizeTrustedOrigin(input.origin);
			return editOwnerOrigins(ctx.session.activeOrganizationId, (list) =>
				list.filter((o) => !sameOrigin(o, origin)),
			);
		}),

	updateTrustedOrigin: adminProcedure
		.use(requireSensitiveVerification)
		.input(
			z.object({ oldOrigin: z.string().min(1), newOrigin: z.string().min(1) }),
		)
		.mutation(({ ctx, input }) => {
			const from = normalizeTrustedOrigin(input.oldOrigin);
			const to = normalizeTrustedOrigin(input.newOrigin);
			return editOwnerOrigins(ctx.session.activeOrganizationId, (list) =>
				list.map((o) => (sameOrigin(o, from) ? to : o)),
			);
		}),
});
