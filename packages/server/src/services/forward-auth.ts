import { db } from "@kukernet/server/db";
import {
	forwardAuthSettings,
	server,
	ssoProvider,
} from "@kukernet/server/db/schema";
import { checkServicePermissionAndAccess } from "@kukernet/server/services/permission";
import {
	deriveBaseDomain,
	deriveCookieSecret,
	type ForwardAuthOidcConfig,
	forwardAuthCallbackUrl,
	isForwardAuthRunning,
	removeForwardAuth,
	setupForwardAuth,
} from "@kukernet/server/setup/forward-auth-setup";
import { manageDomain } from "@kukernet/server/utils/traefik/domain";
import {
	manageForwardAuthDomain,
	removeForwardAuthDomain,
	removeForwardAuthMiddleware,
} from "@kukernet/server/utils/traefik/forward-auth";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, isNotNull, isNull } from "drizzle-orm";
import { findApplicationById, updateApplication } from "./application";
import { findDomainById, updateDomainById } from "./domain";
import {
	applyPreviewForwardAuth,
	findPreviewDeploymentsByApplicationId,
} from "./preview-deployment";

type OrgCtx = { session: { activeOrganizationId: string } };
type ServerKey = string | null;
type CertificateType = "none" | "letsencrypt" | "custom";

const OK = { ok: true } as const;
const PROXY_PROBE_TIMEOUT_MS = 4000;

const fail = (code: TRPCError["code"], message: string) =>
	new TRPCError({ code, message });

// ---------------------------------------------------------------------------
// Per-server settings row (serverId = null is the host KukerNet runs on)
// ---------------------------------------------------------------------------

const rowFor = (serverId: ServerKey) =>
	serverId
		? eq(forwardAuthSettings.serverId, serverId)
		: isNull(forwardAuthSettings.serverId);

export const getForwardAuthSettings = (serverId: ServerKey) =>
	db.query.forwardAuthSettings.findFirst({ where: rowFor(serverId) });

export const setForwardAuthSettings = async (input: {
	organizationId: string;
	serverId: ServerKey;
	authDomain: string;
	https: boolean;
	certificateType: CertificateType;
	customCertResolver?: string | null;
}) => {
	const previous = await getForwardAuthSettings(input.serverId);
	const columns = {
		authDomain: input.authDomain,
		baseDomain: deriveBaseDomain(input.authDomain),
		https: input.https,
		certificateType: input.certificateType,
		customCertResolver: input.customCertResolver ?? null,
	};

	if (previous) {
		await db
			.update(forwardAuthSettings)
			.set(columns)
			.where(rowFor(input.serverId));
	} else {
		await db
			.insert(forwardAuthSettings)
			.values({ ...columns, serverId: input.serverId });
	}

	await manageForwardAuthDomain(input.serverId, {
		authDomain: input.authDomain,
		https: input.https,
		certificateType: input.certificateType,
		customCertResolver: input.customCertResolver,
	});

	// A live proxy keeps the old domain in its env until redeployed.
	if (
		previous?.providerId &&
		(await isForwardAuthRunning(input.serverId ?? undefined))
	) {
		await deployForwardAuthOnServer({
			serverId: input.serverId ?? undefined,
			providerId: previous.providerId,
			organizationId: input.organizationId,
		});
	}

	return { callbackUrl: forwardAuthCallbackUrl(input.authDomain, input.https) };
};

export const removeForwardAuthSettings = async (serverId: ServerKey) => {
	if (!(await getForwardAuthSettings(serverId))) return OK;
	await removeForwardAuthDomain(serverId);
	await db.delete(forwardAuthSettings).where(rowFor(serverId));
	return OK;
};

// ---------------------------------------------------------------------------
// Identity providers
// ---------------------------------------------------------------------------

/** Only OIDC providers can drive the proxy. */
export const listSsoProvidersForOrg = (organizationId: string) =>
	db.query.ssoProvider.findMany({
		where: and(
			eq(ssoProvider.organizationId, organizationId),
			isNotNull(ssoProvider.oidcConfig),
		),
		columns: { providerId: true, issuer: true, domain: true },
		orderBy: [asc(ssoProvider.createdAt)],
	});

const loadOidcClient = async (
	providerId: string,
	organizationId: string,
): Promise<ForwardAuthOidcConfig> => {
	const row = await db.query.ssoProvider.findFirst({
		where: and(
			eq(ssoProvider.providerId, providerId),
			eq(ssoProvider.organizationId, organizationId),
		),
		columns: { issuer: true, oidcConfig: true },
	});
	if (!row) throw fail("NOT_FOUND", "SSO provider not found");
	if (!row.oidcConfig) {
		throw fail(
			"BAD_REQUEST",
			"Forward-auth requires an OIDC provider — SAML is not supported.",
		);
	}

	let cfg: {
		clientId?: string;
		clientSecret?: string;
		scopes?: string[];
		skipDiscovery?: boolean;
	} | null;
	try {
		cfg = JSON.parse(row.oidcConfig);
	} catch {
		throw fail(
			"INTERNAL_SERVER_ERROR",
			"Failed to parse the SSO provider OIDC configuration",
		);
	}
	if (!cfg?.clientId || !cfg.clientSecret) {
		throw fail(
			"BAD_REQUEST",
			"SSO provider OIDC config is missing clientId/clientSecret",
		);
	}

	return {
		clientId: cfg.clientId,
		clientSecret: cfg.clientSecret,
		issuer: row.issuer,
		scopes: cfg.scopes,
		skipDiscovery: cfg.skipDiscovery,
	};
};

// ---------------------------------------------------------------------------
// Proxy lifecycle
// ---------------------------------------------------------------------------

export const deployForwardAuthOnServer = async (input: {
	serverId?: string;
	providerId: string;
	organizationId: string;
}) => {
	const target = input.serverId ?? null;
	const settings = await getForwardAuthSettings(target);
	if (!settings) {
		throw fail(
			"PRECONDITION_FAILED",
			"Set the authentication domain for this server before deploying the proxy.",
		);
	}
	const oidc = await loadOidcClient(input.providerId, input.organizationId);

	await setupForwardAuth({
		serverId: input.serverId,
		oidc,
		cookieSecret: deriveCookieSecret(
			`${input.serverId ?? "host"}:${settings.baseDomain}`,
		),
		authDomain: settings.authDomain,
		baseDomain: settings.baseDomain,
		authDomainHttps: settings.https,
	});

	if (settings.providerId !== input.providerId) {
		await db
			.update(forwardAuthSettings)
			.set({ providerId: input.providerId })
			.where(rowFor(target));
	}
	return OK;
};

export const removeForwardAuthProxy = async (serverId: ServerKey) => {
	await removeForwardAuth(serverId ?? undefined);
	await db
		.update(forwardAuthSettings)
		.set({ providerId: null })
		.where(rowFor(serverId));
	return OK;
};

const probeProxy = async (
	serverId: ServerKey,
): Promise<"running" | "stopped" | "unknown"> => {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const deadline = new Promise<never>((_, reject) => {
		timer = setTimeout(
			() => reject(new Error("timeout")),
			PROXY_PROBE_TIMEOUT_MS,
		);
	});
	try {
		const up = await Promise.race([
			isForwardAuthRunning(serverId ?? undefined),
			deadline,
		]);
		return up ? "running" : "stopped";
	} catch {
		return "unknown";
	} finally {
		clearTimeout(timer);
	}
};

export const getForwardAuthServerStatus = async (organizationId: string) => {
	const remote = await db.query.server.findMany({
		where: and(
			eq(server.organizationId, organizationId),
			isNotNull(server.sshKeyId),
			eq(server.serverType, "deploy"),
		),
		columns: { serverId: true, name: true, ipAddress: true },
		orderBy: [desc(server.createdAt)],
	});

	const targets: {
		serverId: ServerKey;
		name: string;
		ipAddress: string | null;
	}[] = [
		{ serverId: null, name: "KukerNet Server (local)", ipAddress: null },
		...remote,
	];

	return Promise.all(
		targets.map(async (target) => {
			const [settings, status] = await Promise.all([
				getForwardAuthSettings(target.serverId),
				probeProxy(target.serverId),
			]);
			return {
				serverId: target.serverId,
				name: target.name,
				ipAddress: target.ipAddress,
				status,
				authDomain: settings?.authDomain ?? null,
				https: settings?.https ?? true,
				certificateType: settings?.certificateType ?? "letsencrypt",
				customCertResolver: settings?.customCertResolver ?? null,
				callbackUrl: settings
					? forwardAuthCallbackUrl(settings.authDomain, settings.https)
					: null,
			};
		}),
	);
};

/** The proxy must be configured and up before any domain can depend on it. */
const requireReadyProxy = async (serverId: ServerKey) => {
	const settings = await getForwardAuthSettings(serverId);
	if (!settings?.providerId) {
		throw fail(
			"PRECONDITION_FAILED",
			"Deploy the authentication proxy for this server in SSO settings first.",
		);
	}
	if (!(await isForwardAuthRunning(serverId ?? undefined))) {
		throw fail(
			"PRECONDITION_FAILED",
			"The authentication proxy is not deployed on this server. Deploy it in SSO settings first.",
		);
	}
	return settings;
};

// ---------------------------------------------------------------------------
// Per-domain switches
// ---------------------------------------------------------------------------

const APPLICATION_ONLY =
	"SSO forward-auth is currently only supported on application domains";

export const getDomainSsoStatus = async (ctx: OrgCtx, domainId: string) => {
	const domain = await findDomainById(domainId);
	if (domain.applicationId) {
		await checkServicePermissionAndAccess(ctx as never, domain.applicationId, {
			domain: ["read"],
		});
	}
	return { enabled: !!domain.forwardAuthEnabled };
};

export const assertApplicationDomainAccess = async (
	ctx: OrgCtx,
	domainId: string,
	action: "create" | "delete",
) => {
	const domain = await findDomainById(domainId);
	if (!domain.applicationId) throw fail("BAD_REQUEST", APPLICATION_ONLY);
	await checkServicePermissionAndAccess(ctx as never, domain.applicationId, {
		domain: [action],
	});
	return domain;
};

const loadApplicationDomain = async (domainId: string) => {
	const domain = await findDomainById(domainId);
	if (!domain.applicationId) throw fail("BAD_REQUEST", APPLICATION_ONLY);
	return { domain, application: await findApplicationById(domain.applicationId) };
};

export const enableForwardAuthOnDomain = async (input: {
	domainId: string;
}) => {
	const { application } = await loadApplicationDomain(input.domainId);
	await requireReadyProxy(application.serverId ?? null);

	await updateDomainById(input.domainId, { forwardAuthEnabled: true });
	await manageDomain(application, await findDomainById(input.domainId));
	return OK;
};

export const disableForwardAuthOnDomain = async (input: {
	domainId: string;
}) => {
	const { application, domain } = await loadApplicationDomain(input.domainId);

	await updateDomainById(input.domainId, { forwardAuthEnabled: false });
	await manageDomain(application, await findDomainById(input.domainId));
	await removeForwardAuthMiddleware(application, domain.uniqueConfigKey);
	return OK;
};

// ---------------------------------------------------------------------------
// Preview deployments
// ---------------------------------------------------------------------------

// The proxy sets its session cookie on the auth base domain (Secure when the
// auth domain is HTTPS), so previews must live under that domain and scheme.
export const assertPreviewMatchesAuthSettings = (
	settings: { baseDomain: string; https: boolean },
	preview: { previewWildcard: string | null; previewHttps: boolean },
) => {
	const wildcard = preview.previewWildcard || "*.sslip.io";
	const base = settings.baseDomain.toLowerCase();
	const underBase =
		wildcard.startsWith("*.") && wildcard.slice(1).toLowerCase().endsWith(base);
	if (!underBase) {
		throw fail(
			"BAD_REQUEST",
			`The preview wildcard domain (${wildcard}) must be under the SSO authentication base domain (*${base}).`,
		);
	}
	if (settings.https && !preview.previewHttps) {
		throw fail(
			"BAD_REQUEST",
			"Preview deployments must use HTTPS when the SSO authentication domain does.",
		);
	}
};

export const setPreviewForwardAuth = async (input: {
	applicationId: string;
	enabled: boolean;
}) => {
	const application = await findApplicationById(input.applicationId);

	if (input.enabled) {
		const settings = await requireReadyProxy(application.serverId ?? null);
		assertPreviewMatchesAuthSettings(settings, application);
	}

	await updateApplication(input.applicationId, {
		previewForwardAuthEnabled: input.enabled,
	});

	const previews = await findPreviewDeploymentsByApplicationId(
		input.applicationId,
	);
	for (const preview of previews) {
		if (!preview.domain) continue;
		await applyPreviewForwardAuth(
			{ ...application, appName: preview.appName },
			preview.domain.domainId,
			input.enabled,
		);
	}
	return application;
};

// ---------------------------------------------------------------------------
// Allowlists
// ---------------------------------------------------------------------------

const cleanEntries = (
	raw: string[] | null,
	map: (value: string) => string = (v) => v,
) => {
	const unique = [...new Set((raw ?? []).map(map))];
	if (unique.includes("")) {
		throw fail("BAD_REQUEST", "Allowlist entries can't be empty");
	}
	return unique.length ? unique : null;
};

export const setSsoAllowlist = async (input: {
	applicationId: string;
	emails: string[] | null;
	groups: string[] | null;
	emailDomains: string[] | null;
}) => {
	await updateApplication(input.applicationId, {
		ssoAllowedEmails: cleanEntries(input.emails),
		ssoAllowedGroups: cleanEntries(input.groups),
		ssoAllowedEmailDomains: cleanEntries(input.emailDomains, (v) =>
			v.replace(/^@/, ""),
		),
	});

	// Re-render the traefik config of every protected domain.
	const application = await findApplicationById(input.applicationId);
	for (const domain of application.domains) {
		if (domain.forwardAuthEnabled) await manageDomain(application, domain);
	}
	const previews = await findPreviewDeploymentsByApplicationId(
		input.applicationId,
	);
	for (const preview of previews) {
		if (!preview.domain?.forwardAuthEnabled) continue;
		await manageDomain(
			{ ...application, appName: preview.appName },
			preview.domain,
		);
	}
	return application;
};
