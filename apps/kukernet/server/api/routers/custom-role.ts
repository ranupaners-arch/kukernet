import { db } from "@kukernet/server/db";
import {
	member,
	organization,
	organizationRole,
	user,
} from "@kukernet/server/db/schema";
import { statements } from "@kukernet/server/lib/access-control";
import { DOMAIN_PATTERN_REGEX } from "@kukernet/server/services/permission";
import { TRPCError } from "@trpc/server";
import { and, count, eq } from "drizzle-orm";
import { z } from "zod";
import {
	adminProcedure,
	createTRPCRouter,
	protectedProcedure,
	requireSensitiveVerification,
} from "../trpc";
import { audit } from "../utils/audit";

type PermissionMap = Record<string, string[]>;

const BUILT_IN_ROLES = new Set(["owner", "admin", "member"]);
const MAX_ROLES_PER_ORG = 10;
// Resources the organization plugin manages on its own.
const NON_ASSIGNABLE = new Set(["organization", "invitation", "team", "ac"]);

const isBuiltIn = (name: string) => BUILT_IN_ROLES.has(name);

const customName = z
	.string()
	.min(1)
	.max(50)
	.refine(
		(n) => !isBuiltIn(n),
		"Cannot use reserved role names (owner, admin, member)",
	);

const permissionMap = z.record(z.string(), z.array(z.string()));

const domainList = z
	.array(z.string())
	.transform((items) => [
		...new Set(items.map((s) => s.trim().toLowerCase()).filter(Boolean)),
	])
	.refine((items) => items.every((s) => DOMAIN_PATTERN_REGEX.test(s)), {
		message: "Allowed domains must be wildcards like *.lab.example.com",
	});

const badRequest = (message: string) =>
	new TRPCError({ code: "BAD_REQUEST", message });

const unionOf = <T>(a: T[], b: T[]) => [...new Set([...a, ...b])];

/** Scope predicate for a single role inside the caller's organization. */
const roleScope = (orgId: string, role: string) =>
	and(
		eq(organizationRole.organizationId, orgId),
		eq(organizationRole.role, role),
	);

const checkPermissions = (map: PermissionMap) => {
	for (const [resource, actions] of Object.entries(map)) {
		if (NON_ASSIGNABLE.has(resource)) {
			throw badRequest(
				`Resource "${resource}" is managed internally and cannot be assigned to custom roles`,
			);
		}
		const known = (statements as Record<string, readonly string[]>)[resource];
		if (!known) {
			throw badRequest(`Unknown resource: ${resource}`);
		}
		const unknownAction = actions.find((a) => !known.includes(a));
		if (unknownAction !== undefined) {
			throw badRequest(
				`Invalid action "${unknownAction}" for resource "${resource}". Valid actions: ${known.join(", ")}`,
			);
		}
	}
};

// Domain-limited roles must not hold grants that can expose arbitrary hosts:
// traefik file writes (custom routers) and a server terminal (root shell).
const checkDomainCompatibility = (map: PermissionMap, domains?: string[]) => {
	if (!domains?.length) return;
	const canBypass =
		map.traefikFiles?.includes("write") || map.server?.includes("terminal");
	if (canBypass) {
		throw badRequest(
			"Roles with allowed domains cannot have Traefik files write or server terminal permissions",
		);
	}
};

const nameTaken = async (orgId: string, role: string) =>
	!!(await db.query.organizationRole.findFirst({
		where: roleScope(orgId, role),
		columns: { id: true },
	}));

export const customRoleRouter = createTRPCRouter({
	all: protectedProcedure.query(async ({ ctx }) => {
		const orgId = ctx.session.activeOrganizationId;
		const [rows, counts] = await Promise.all([
			db.query.organizationRole.findMany({
				where: eq(organizationRole.organizationId, orgId),
			}),
			db
				.select({ role: member.role, total: count() })
				.from(member)
				.where(eq(member.organizationId, orgId))
				.groupBy(member.role),
		]);
		const totals = new Map(counts.map((c) => [c.role, c.total]));

		// A role can be stored across several rows; fold them into one entry.
		const folded = new Map<
			string,
			{
				role: string;
				permissions: PermissionMap;
				allowedDomains: string[];
				requireHttps: boolean;
				createdAt: Date;
				ids: string[];
				memberCount: number;
			}
		>();
		for (const row of rows) {
			const perms = JSON.parse(row.permission) as PermissionMap;
			const entry = folded.get(row.role);
			if (!entry) {
				folded.set(row.role, {
					role: row.role,
					permissions: perms,
					allowedDomains: row.allowedDomains ?? [],
					requireHttps: row.requireHttps,
					createdAt: row.createdAt,
					ids: [row.id],
					memberCount: totals.get(row.role) ?? 0,
				});
				continue;
			}
			for (const [resource, actions] of Object.entries(perms)) {
				entry.permissions[resource] = unionOf(
					entry.permissions[resource] ?? [],
					actions,
				);
			}
			entry.allowedDomains = unionOf(
				entry.allowedDomains,
				row.allowedDomains ?? [],
			);
			entry.requireHttps ||= row.requireHttps;
			entry.ids.push(row.id);
		}
		return [...folded.values()];
	}),

	create: adminProcedure
		.use(requireSensitiveVerification)
		.input(
			z.object({
				roleName: customName,
				permissions: permissionMap,
				allowedDomains: domainList.optional(),
				requireHttps: z.boolean().optional(),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			const orgId = ctx.session.activeOrganizationId;
			const current = await db.query.organizationRole.findMany({
				where: eq(organizationRole.organizationId, orgId),
				columns: { role: true },
			});
			const names = new Set(current.map((r) => r.role));
			if (names.size >= MAX_ROLES_PER_ORG) {
				throw badRequest(
					`Maximum of ${MAX_ROLES_PER_ORG} custom roles per organization reached`,
				);
			}
			if (names.has(input.roleName)) {
				throw new TRPCError({
					code: "CONFLICT",
					message: `Role "${input.roleName}" already exists`,
				});
			}
			checkPermissions(input.permissions);
			checkDomainCompatibility(input.permissions, input.allowedDomains);

			const [created] = await db
				.insert(organizationRole)
				.values({
					organizationId: orgId,
					role: input.roleName,
					permission: JSON.stringify(input.permissions),
					allowedDomains: input.allowedDomains?.length
						? input.allowedDomains
						: null,
					requireHttps: input.requireHttps ?? false,
				})
				.returning();

			await audit(ctx, {
				action: "create",
				resourceType: "customRole",
				resourceName: input.roleName,
			});
			return created;
		}),

	update: adminProcedure
		.use(requireSensitiveVerification)
		.input(
			z.object({
				roleName: z.string().min(1),
				newRoleName: customName.optional(),
				permissions: permissionMap,
				allowedDomains: domainList.optional(),
				requireHttps: z.boolean().optional(),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			const orgId = ctx.session.activeOrganizationId;
			if (isBuiltIn(input.roleName)) {
				throw badRequest("Cannot modify built-in roles");
			}
			checkPermissions(input.permissions);

			// When domains are not part of the request, validate against what is stored.
			let domains = input.allowedDomains;
			if (domains === undefined) {
				const stored = await db.query.organizationRole.findMany({
					where: roleScope(orgId, input.roleName),
					columns: { allowedDomains: true },
				});
				domains = stored.flatMap((r) => r.allowedDomains ?? []);
			}
			checkDomainCompatibility(input.permissions, domains);

			const finalName = input.newRoleName ?? input.roleName;
			if (finalName !== input.roleName) {
				if (await nameTaken(orgId, finalName)) {
					throw new TRPCError({
						code: "CONFLICT",
						message: `Role "${finalName}" already exists`,
					});
				}
				// Keep assigned members attached to the renamed role.
				await db
					.update(member)
					.set({ role: finalName })
					.where(
						and(
							eq(member.organizationId, orgId),
							eq(member.role, input.roleName),
						),
					);
			}

			const [updated] = await db
				.update(organizationRole)
				.set({
					role: finalName,
					permission: JSON.stringify(input.permissions),
					...(input.allowedDomains !== undefined && {
						allowedDomains: input.allowedDomains.length
							? input.allowedDomains
							: null,
					}),
					...(input.requireHttps !== undefined && {
						requireHttps: input.requireHttps,
					}),
				})
				.where(roleScope(orgId, input.roleName))
				.returning();

			await audit(ctx, {
				action: "update",
				resourceType: "customRole",
				resourceName: finalName,
			});
			return updated;
		}),

	remove: adminProcedure
		.use(requireSensitiveVerification)
		.input(z.object({ roleName: z.string().min(1) }))
		.mutation(async ({ input, ctx }) => {
			const orgId = ctx.session.activeOrganizationId;
			const { roleName } = input;
			if (isBuiltIn(roleName)) {
				throw badRequest("Cannot delete built-in roles");
			}

			const [{ assigned = 0 } = {}] = await db
				.select({ assigned: count() })
				.from(member)
				.where(
					and(eq(member.organizationId, orgId), eq(member.role, roleName)),
				);
			if (assigned > 0) {
				throw badRequest(
					`Cannot delete role "${roleName}": ${assigned} member(s) are currently assigned to it. Reassign them first.`,
				);
			}

			const removed = await db
				.delete(organizationRole)
				.where(roleScope(orgId, roleName))
				.returning({ id: organizationRole.id });
			if (removed.length === 0) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: `Role "${roleName}" not found`,
				});
			}

			// Organizations defaulting to this role fall back to the built-in default.
			await db
				.update(organization)
				.set({ defaultRole: null })
				.where(
					and(
						eq(organization.id, orgId),
						eq(organization.defaultRole, roleName),
					),
				);

			await audit(ctx, {
				action: "delete",
				resourceType: "customRole",
				resourceName: roleName,
			});
			return { deleted: removed.length };
		}),

	membersByRole: protectedProcedure
		.input(z.object({ roleName: z.string().min(1) }))
		.query(({ input, ctx }) =>
			db
				.select({
					id: member.id,
					userId: member.userId,
					email: user.email,
					firstName: user.firstName,
					lastName: user.lastName,
				})
				.from(member)
				.innerJoin(user, eq(member.userId, user.id))
				.where(
					and(
						eq(member.organizationId, ctx.session.activeOrganizationId),
						eq(member.role, input.roleName),
					),
				),
		),

	getStatements: protectedProcedure.query(() => statements),
});
