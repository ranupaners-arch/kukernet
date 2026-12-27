import {
	assertApplicationDomainAccess,
	deployForwardAuthOnServer,
	disableForwardAuthOnDomain,
	enableForwardAuthOnDomain,
	findServerById,
	findShadowedHostsSafely,
	forwardAuthCallbackUrl,
	getDomainSsoStatus,
	getForwardAuthServerStatus,
	getForwardAuthSettings,
	listSsoProvidersForOrg,
	removeForwardAuthProxy,
	removeForwardAuthSettings,
	setForwardAuthSettings,
	setPreviewForwardAuth,
	setSsoAllowlist,
} from "@kukernet/server";
import {
	apiDeployForwardAuthOnServer,
	apiForwardAuthDomainTarget,
	apiForwardAuthServerTarget,
	apiSetForwardAuthSettings,
	apiSetPreviewForwardAuth,
	apiSetSsoAllowlist,
} from "@kukernet/server/db/schema";
import { checkServicePermissionAndAccess } from "@kukernet/server/services/permission";
import { TRPCError } from "@trpc/server";
import {
	adminProcedure,
	createTRPCRouter,
	requireSensitiveVerification,
	withPermission,
} from "@/server/api/trpc";
import { audit } from "@/server/api/utils/audit";

/** A null/undefined serverId means the host running KukerNet. */
const assertServerInOrg = async (
	serverId: string | null | undefined,
	organizationId: string | undefined,
) => {
	if (!serverId) return;
	const target = await findServerById(serverId);
	if (target.organizationId !== organizationId) {
		throw new TRPCError({
			code: "UNAUTHORIZED",
			message: "You are not authorized to access this server",
		});
	}
};

const serverAudit = (
	ctx: Parameters<typeof audit>[0],
	action: "create" | "update" | "delete",
	serverId: string | null | undefined,
	resourceName: string,
) =>
	audit(ctx, {
		action,
		resourceType: "server",
		resourceId: serverId ?? "local",
		resourceName,
	});

const applicationAudit = (
	ctx: Parameters<typeof audit>[0],
	app: { applicationId: string; appName: string },
) =>
	audit(ctx, {
		action: "update",
		resourceType: "application",
		resourceId: app.applicationId,
		resourceName: app.appName,
	});

const domainAudit = (
	ctx: Parameters<typeof audit>[0],
	domain: { domainId: string; host: string },
) =>
	audit(ctx, {
		action: "update",
		resourceType: "domain",
		resourceId: domain.domainId,
		resourceName: domain.host,
	});

export const forwardAuthRouter = createTRPCRouter({
	// ---- per-server authentication domain ----
	getAuthDomain: adminProcedure
		.input(apiForwardAuthServerTarget)
		.query(async ({ ctx, input }) => {
			await assertServerInOrg(
				input.serverId,
				ctx.session?.activeOrganizationId,
			);
			const settings = await getForwardAuthSettings(input.serverId);
			if (!settings) return null;
			return {
				host: settings.authDomain,
				https: settings.https,
				certificateType: settings.certificateType,
				customCertResolver: settings.customCertResolver,
				callbackUrl: forwardAuthCallbackUrl(
					settings.authDomain,
					settings.https,
				),
			};
		}),

	setAuthDomain: adminProcedure
		.use(requireSensitiveVerification)
		.input(apiSetForwardAuthSettings)
		.mutation(async ({ ctx, input }) => {
			const organizationId = ctx.session.activeOrganizationId;
			await assertServerInOrg(input.serverId, organizationId);
			const saved = await setForwardAuthSettings({
				organizationId,
				serverId: input.serverId,
				authDomain: input.authDomain,
				https: input.https,
				certificateType: input.certificateType,
				customCertResolver: input.customCertResolver,
			});
			await serverAudit(ctx, "update", input.serverId, "forward-auth-domain");
			const certificateConflicts = await findShadowedHostsSafely(
				input.serverId ?? null,
				{ host: input.authDomain },
			);
			return { ...saved, certificateConflicts };
		}),

	removeAuthDomain: adminProcedure
		.use(requireSensitiveVerification)
		.input(apiForwardAuthServerTarget)
		.mutation(async ({ ctx, input }) => {
			await assertServerInOrg(
				input.serverId,
				ctx.session?.activeOrganizationId,
			);
			const result = await removeForwardAuthSettings(input.serverId);
			await serverAudit(ctx, "delete", input.serverId, "forward-auth-domain");
			return result;
		}),

	// ---- proxy deployment ----
	listProviders: adminProcedure.query(({ ctx }) =>
		listSsoProvidersForOrg(ctx.session.activeOrganizationId),
	),

	serverStatus: adminProcedure.query(({ ctx }) =>
		getForwardAuthServerStatus(ctx.session.activeOrganizationId),
	),

	deployOnServer: adminProcedure
		.input(apiDeployForwardAuthOnServer)
		.mutation(async ({ ctx, input }) => {
			const organizationId = ctx.session.activeOrganizationId;
			await assertServerInOrg(
				input.serverId,
				ctx.session?.activeOrganizationId,
			);
			const result = await deployForwardAuthOnServer({
				serverId: input.serverId ?? undefined,
				providerId: input.providerId,
				organizationId,
			});
			await serverAudit(ctx, "create", input.serverId, "forward-auth");
			return result;
		}),

	removeOnServer: adminProcedure
		.use(requireSensitiveVerification)
		.input(apiForwardAuthServerTarget)
		.mutation(async ({ ctx, input }) => {
			await assertServerInOrg(
				input.serverId,
				ctx.session?.activeOrganizationId,
			);
			const result = await removeForwardAuthProxy(input.serverId);
			await serverAudit(ctx, "delete", input.serverId, "forward-auth");
			return result;
		}),

	// ---- per-domain switches ----
	status: withPermission("domain", "read")
		.input(apiForwardAuthDomainTarget)
		.query(({ ctx, input }) => getDomainSsoStatus(ctx, input.domainId)),

	enable: withPermission("domain", "create")
		.use(requireSensitiveVerification)
		.input(apiForwardAuthDomainTarget)
		.mutation(async ({ ctx, input }) => {
			const domain = await assertApplicationDomainAccess(
				ctx,
				input.domainId,
				"create",
			);
			const result = await enableForwardAuthOnDomain(input);
			await domainAudit(ctx, domain);
			return result;
		}),

	disable: withPermission("domain", "create")
		.use(requireSensitiveVerification)
		.input(apiForwardAuthDomainTarget)
		.mutation(async ({ ctx, input }) => {
			const domain = await assertApplicationDomainAccess(
				ctx,
				input.domainId,
				"create",
			);
			const result = await disableForwardAuthOnDomain(input);
			await domainAudit(ctx, domain);
			return result;
		}),

	// ---- per-application settings ----
	setPreviewEnabled: withPermission("domain", "create")
		.input(apiSetPreviewForwardAuth)
		.mutation(async ({ ctx, input }) => {
			await checkServicePermissionAndAccess(ctx, input.applicationId, {
				domain: ["create"],
			});
			await applicationAudit(ctx, await setPreviewForwardAuth(input));
			return { ok: true } as const;
		}),

	setAllowlist: withPermission("domain", "create")
		.use(requireSensitiveVerification)
		.input(apiSetSsoAllowlist)
		.mutation(async ({ ctx, input }) => {
			await checkServicePermissionAndAccess(ctx, input.applicationId, {
				domain: ["create"],
			});
			await applicationAudit(ctx, await setSsoAllowlist(input));
			return { ok: true } as const;
		}),
});
