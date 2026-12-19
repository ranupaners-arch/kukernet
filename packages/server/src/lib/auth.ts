import type { IncomingMessage } from "node:http";
import { apiKey } from "@better-auth/api-key";
import { passkey } from "@better-auth/passkey";
import { scim } from "@better-auth/scim";
import { sso } from "@better-auth/sso";
import * as bcrypt from "bcrypt";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import {
	APIError,
	createAuthMiddleware,
	getSessionFromCtx,
	isAPIError,
} from "better-auth/api";
import { admin, organization, twoFactor } from "better-auth/plugins";
import { and, desc, eq } from "drizzle-orm";
import { db } from "../db";
import * as schema from "../db/schema";
import {
	getTrustedOrigins,
	getTrustedProviders,
	getUserByToken,
} from "../services/admin";
import { createAuditLog } from "../services/audit-log";
import { resolveOrganizationDefaultRole } from "../services/default-role";
import { transferGitProvidersToOrganizationOwner } from "../services/git-provider";
import {
	isSensitiveActionAllowed,
	SENSITIVE_VERIFICATION_REQUIRED,
} from "../services/sensitive-action";
import {
	canChangeSignInFactors,
	computeSignInBlock,
	getSignInBlockForOrg,
	getUserOrganizationsRequiring,
	resolveAuthMethod,
	type SignInBlock,
} from "../services/sign-in-requirement";
import {
	getWebServerSettings,
	updateWebServerSettings,
} from "../services/web-server-settings";
import {
	isWeakNewPassword,
	STRONG_PASSWORD_MESSAGE,
} from "../utils/password-validation";
import { getPublicIpWithFallback } from "../wss/utils";
import { ac, adminRole, memberRole, ownerRole } from "./access-control";
import {
	emitAuditEvent,
	isAuditStreamEnabled,
	redactAuditValue,
	requestNetworkFields,
} from "./audit-stream";
import { betterAuthSecret } from "./auth-secret";

const resolveTrustedOrigins = async () => {
	try {
		const [trustedOrigins, settings] = await Promise.all([
			getTrustedOrigins(),
			getWebServerSettings(),
		]);

		if (!settings) return [];

		const devOrigins =
			process.env.NODE_ENV === "development" ? ["http://localhost:3000"] : [];
		return [
			...(settings?.serverIp ? [`http://${settings?.serverIp}:3000`] : []),
			...(settings?.host ? [`https://${settings?.host}`] : []),
			...devOrigins,
			...trustedOrigins,
		];
	} catch (error) {
		console.error("Failed to resolve trusted origins:", error);
		return [];
	}
};

const SENSITIVE_AUTH_PATHS = [
	"/organization/remove-member",
	"/organization/cancel-invitation",
	"/organization/leave",
	"/organization/create-role",
	"/organization/update-role",
	"/organization/delete-role",
	"/api-key/delete",
	"/sso/update-provider",
	"/sso/delete-provider",
	"/passkey/generate-register-options",
	"/passkey/verify-registration",
	"/passkey/delete-passkey",
	"/link-social",
	"/unlink-account",
	"/two-factor/enable",
	"/two-factor/disable",
	"/two-factor/get-totp-uri",
	"/two-factor/generate-backup-codes",
	"/change-password",
];

// Read-only, or only lowers privilege (an impersonated session can never pass the check).
const UNGUARDED_ADMIN_PATHS = [
	"/admin/list-users",
	"/admin/stop-impersonating",
];

const SENSITIVE_AUTH_GET_PATHS = [
	"/callback/",
	"/oauth2/callback",
	"/sso/callback",
	"/verify-email",
	"/admin/",
	"/api-key/",
	"/list-sessions",
	"/two-factor/",
];

type AuthHookContext = Parameters<typeof getSessionFromCtx>[0];

// better-auth endpoints that read or change an organization without going through tRPC.
const SIGN_IN_GATED_AUTH_PATHS = [
	"/organization/remove-member",
	"/organization/cancel-invitation",
	"/organization/create-role",
	"/organization/update-role",
	"/organization/delete-role",
	"/organization/list-members",
	"/organization/list-roles",
	"/organization/get-role",
	"/sso/register",
	"/sso/update-provider",
	"/sso/delete-provider",
	"/sso/get-provider",
	"/sso/request-domain-verification",
	"/sso/verify-domain",
];

// Changing second factors from a password-only session would let someone with just the password satisfy a passkey requirement.
const SIGN_IN_FACTOR_PATHS = [
	"/passkey/generate-register-options",
	"/passkey/verify-registration",
	"/passkey/delete-passkey",
	"/two-factor/enable",
];

type HookSession = NonNullable<Awaited<ReturnType<typeof getSessionFromCtx>>>;

const resolveAuthPathOrganizationIds = async (
	ctx: AuthHookContext,
	current: HookSession,
): Promise<string[]> => {
	const body = (ctx.body ?? {}) as Record<string, unknown>;
	const query = (ctx.query ?? {}) as Record<string, unknown>;
	const active = current.session.activeOrganizationId ?? undefined;

	if (ctx.path === "/organization/cancel-invitation") {
		const invitationId = body.invitationId;
		if (typeof invitationId !== "string") return [];
		const row = await db.query.invitation.findFirst({
			where: eq(schema.invitation.id, invitationId),
			columns: { organizationId: true },
		});
		return row ? [row.organizationId] : [];
	}

	if (ctx.path === "/sso/providers") {
		return active ? [active] : [];
	}

	if (ctx.path.startsWith("/sso/") && ctx.path !== "/sso/register") {
		const providerId = body.providerId ?? query.providerId;
		if (typeof providerId !== "string") return [];
		const provider = await db.query.ssoProvider.findFirst({
			where: eq(schema.ssoProvider.providerId, providerId),
			columns: { organizationId: true },
		});
		return provider?.organizationId ? [provider.organizationId] : [];
	}

	const target = body.organizationId ?? query.organizationId ?? active;
	return typeof target === "string" && target ? [target] : [];
};

const enforceSignInRequirementOnAuthPath = async (ctx: AuthHookContext) => {
	const isGated =
		SIGN_IN_GATED_AUTH_PATHS.includes(ctx.path) ||
		ctx.path === "/sso/providers";
	const isUnlinkPassword =
		ctx.path === "/unlink-account" &&
		(ctx.body as { providerId?: string } | undefined)?.providerId ===
			"credential";
	const isFactorChange = SIGN_IN_FACTOR_PATHS.includes(ctx.path);
	if (!isGated && !isUnlinkPassword && !isFactorChange) return;

	const current = await getSessionFromCtx(ctx);
	if (!current) return;
	const sessionInfo = current.session as typeof current.session & {
		authMethod?: string | null;
		authProviderId?: string | null;
	};

	if (isGated) {
		const organizationIds = await resolveAuthPathOrganizationIds(ctx, current);
		for (const organizationId of organizationIds) {
			const block = await getSignInBlockForOrg({
				organizationId,
				user: current.user,
				session: sessionInfo,
				isApiKeyRequest: false,
			});
			if (block) throw new APIError("FORBIDDEN", { message: block });
		}
		return;
	}

	if (isUnlinkPassword) {
		if (current.user.twoFactorEnabled) return;
		const orgs = await getUserOrganizationsRequiring(
			current.user.id,
			"two_factor",
		);
		if (orgs.length > 0) {
			throw new APIError("FORBIDDEN", {
				message: `You can't remove your password while ${orgs[0]?.name} requires two-factor authentication. Enable two-factor authentication first.`,
			});
		}
		return;
	}

	if (
		!current.session.impersonatedBy &&
		!(await canChangeSignInFactors({
			user: current.user,
			session: sessionInfo,
		}))
	) {
		throw new APIError("FORBIDDEN", {
			message:
				"An organization you belong to requires passkey sign-in. Sign in again with your passkey, or with your password and authenticator code, to change your passkeys or two-factor authentication.",
		});
	}
};

// Only HTTP calls: server-side auth.api calls (getSession, verifyApiKey) have no request.
const auditAuthRequest = async (ctx: AuthHookContext, outcome: unknown) => {
	const method = ctx.request?.method;
	if (!isAuditStreamEnabled() || !method) return;
	if (
		method === "GET" &&
		!SENSITIVE_AUTH_GET_PATHS.some((path) => ctx.path.startsWith(path))
	) {
		return;
	}
	const error = isAPIError(outcome) ? outcome : undefined;
	// OAuth/SSO callbacks redirect on both outcomes; a failure carries ?error= in the Location.
	const location = error?.headers
		? new Headers(error.headers).get("location")
		: null;
	const redirectError = location
		? new URL(location, "http://localhost").searchParams.get("error")
		: null;
	const ok = (!error || error.statusCode < 400) && !redirectError;
	// Before hooks run ahead of sessionMiddleware, so a rejection there has no session yet.
	const actor =
		ctx.context.newSession ??
		ctx.context.session ??
		(error ? await getSessionFromCtx(ctx).catch(() => null) : null);
	emitAuditEvent({
		source: "auth",
		path: ctx.path,
		type: method,
		ok,
		errorCode: ok
			? undefined
			: (redirectError ?? String(error?.statusCode ?? "")),
		userId: actor?.user.id ?? null,
		userEmail: actor?.user.email ?? null,
		userRole: actor?.user.role ?? null,
		organizationId: actor?.session.activeOrganizationId ?? null,
		sessionId: actor?.session.id ?? null,
		impersonatedBy: actor?.session.impersonatedBy ?? null,
		authMethod: actor ? "session" : "anonymous",
		input: redactAuditValue({ body: ctx.body, query: ctx.query }),
		...requestNetworkFields(ctx.request?.headers),
	});
};

// A before-hook rejection skips the after hook, so it is audited on the way out.
const auditRejections =
	(hook: (ctx: AuthHookContext) => Promise<void>) =>
	async (ctx: AuthHookContext) => {
		try {
			await hook(ctx);
		} catch (error) {
			if (isAPIError(error)) await auditAuthRequest(ctx, error);
			throw error;
		}
	};

const createBetterAuth = () =>
	betterAuth({
		database: drizzleAdapter(db, {
			provider: "pg",
			schema: schema,
		}),
		disabledPaths: [
			"/sso/register",
			"/organization/create",
			"/organization/update",
			"/organization/delete",
			"/organization/update-member-role",
			"/organization/invite-member",
			// Only check membership and return invitation ids, which are sign-up tokens.
			"/organization/list-invitations",
			"/organization/get-full-organization",
			"/api-key/create",
			"/api-key/update",
			"/scim/generate-token",
			"/scim/list-provider-connections",
			"/scim/get-provider-connection",
			"/scim/delete-provider-connection",
			// Let Cloud root admins take over an account without the user's consent.
			"/admin/set-user-password",
			"/admin/update-user",
			"/admin/create-user",
			"/admin/list-user-sessions",
			"/verify-email",
			"/organization/update-member-role",
			"/organization/invite-member",
		],
		secret: betterAuthSecret,
		onAPIError: {
			errorURL: "/",
		},
		advanced: {
			useSecureCookies: false,
			defaultCookieAttributes: {
				sameSite: "lax",
				secure: false,
				httpOnly: true,
				path: "/",
			},
		},

		account: {
			accountLinking: {
				enabled: true,
				async trustedProviders() {
					const fromDb = await getTrustedProviders();
					return ["github", "google", ...fromDb];
				},
				allowDifferentEmails: true,
			},
		},
		appName: "KukerNet",
		socialProviders: {
			github: {
				clientId: process.env.GITHUB_CLIENT_ID as string,
				clientSecret: process.env.GITHUB_CLIENT_SECRET as string,
			},
			google: {
				clientId: process.env.GOOGLE_CLIENT_ID as string,
				clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
			},
		},
		logger: {
			disabled: process.env.NODE_ENV === "production",
		},
		trustedOrigins: resolveTrustedOrigins,
		hooks: {
			before: createAuthMiddleware(
				auditRejections(async (ctx) => {
					ctx.context.trustedOrigins = [
						...(ctx.context.baseURL
							? [new URL(ctx.context.baseURL).origin]
							: []),
						...(await resolveTrustedOrigins()),
					].filter(Boolean);

					await enforceSignInRequirementOnAuthPath(ctx);

					if (
						SENSITIVE_AUTH_PATHS.includes(ctx.path) ||
						(ctx.path.startsWith("/admin/") &&
							!UNGUARDED_ADMIN_PATHS.includes(ctx.path))
					) {
						const current = await getSessionFromCtx(ctx);
						// Calls without a cookie come from server-side auth.api.* usage, already guarded by tRPC.
						if (
							current &&
							!(await isSensitiveActionAllowed({
								sessionId: current.session.id,
								// better-auth authenticates these routes by cookie only, so an x-api-key header must not exempt them.
								isApiKeyRequest: false,
							}))
						) {
							throw new APIError("FORBIDDEN", {
								message: SENSITIVE_VERIFICATION_REQUIRED,
							});
						}
					}

					if (ctx.path === "/admin/remove-user") {
						throw new APIError("FORBIDDEN", {
							message: "Use the account deletion flow to remove users",
						});
					}

					if (ctx.path === "/admin/impersonate-user") {
						const targetUserId = (ctx.body as { userId?: string } | undefined)
							?.userId;
						const target = targetUserId
							? await db.query.user.findFirst({
									where: eq(schema.user.id, targetUserId),
									columns: { allowImpersonation: true },
								})
							: undefined;
						if (!target?.allowImpersonation) {
							throw new APIError("FORBIDDEN", {
								message: "This user has not allowed impersonation",
							});
						}
					}

					if (ctx.path === "/two-factor/enable") {
						const session = await getSessionFromCtx(ctx);
						if (session && !session.user.twoFactorEnabled) {
							await db
								.update(schema.twoFactor)
								.set({ verified: false })
								.where(
									and(
										eq(schema.twoFactor.userId, session.user.id),
										eq(schema.twoFactor.verified, true),
									),
								);
						}
					}

					const isBlockedAuthPath =
						ctx.path.startsWith("/sign-in/email") ||
						ctx.path.startsWith("/sign-in/social") ||
						ctx.path.startsWith("/sign-in/passkey") ||
						ctx.path.startsWith("/sign-up/email") ||
						ctx.path.startsWith("/passkey/verify-authentication") ||
						ctx.path.startsWith("/passkey/generate-authenticate-options");

					if (isBlockedAuthPath) {
						const settings = await getWebServerSettings();
						if (settings?.enforceSSO) {
							throw new APIError("FORBIDDEN", {
								message:
									"SSO is enforced. Direct password, social, and passkey sign-in are disabled.",
							});
						}
					}

					if (isWeakNewPassword(ctx.path, ctx.body)) {
						throw new APIError("BAD_REQUEST", {
							message: STRONG_PASSWORD_MESSAGE,
						});
					}
				}),
			),
			after: createAuthMiddleware(async (ctx) => {
				await auditAuthRequest(ctx, ctx.context.returned);
			}),
		},
		emailVerification: {
			sendOnSignUp: true,
			autoSignInAfterVerification: true,
			sendOnSignIn: true,
			sendVerificationEmail: async () => {},
		},
		emailAndPassword: {
			enabled: true,
			autoSignIn: true,
			requireEmailVerification: false,
			password: {
				async hash(password) {
					return bcrypt.hashSync(password, 10);
				},
				async verify({ hash, password }) {
					return bcrypt.compareSync(password, hash);
				},
			},
		},
		databaseHooks: {
			user: {
				create: {
					before: async (_user, context) => {
						if (context?.path.includes("/scim")) {
							return { data: { emailVerified: true } };
						}
						const xKukernetToken =
							context?.request?.headers?.get("x-kukernet-token");
						if (xKukernetToken) {
							let invitation: Awaited<ReturnType<typeof getUserByToken>>;
							try {
								invitation = await getUserByToken(xKukernetToken);
							} catch {
								throw new APIError("BAD_REQUEST", {
									message: "Invalid invitation token",
								});
							}
							if (invitation.isExpired) {
								throw new APIError("BAD_REQUEST", {
									message: "Invitation has expired",
								});
							}
							if (invitation.status !== "pending") {
								throw new APIError("BAD_REQUEST", {
									message: "Invitation has already been used",
								});
							}
							if (
								_user.email.toLowerCase().trim() !==
								invitation.email.toLowerCase().trim()
							) {
								throw new APIError("BAD_REQUEST", {
									message: "Email does not match invitation",
								});
							}
						} else {
							const isSSORequest = context?.path.includes("/sso");
							if (isSSORequest) {
								return;
							}
							const isAdminPresent = await db.query.member.findFirst({
								where: eq(schema.member.role, "owner"),
							});
							if (isAdminPresent) {
								throw new APIError("BAD_REQUEST", {
									message: "Admin is already created",
								});
							}
						}
					},
					after: async (user, context) => {
						const isSSORequest = context?.path.includes("/sso");
						const isSCIMRequest = context?.path.includes("/scim");
						const isAdminPresent = await db.query.member.findFirst({
							where: eq(schema.member.role, "owner"),
						});

						if (!isAdminPresent) {
							await updateWebServerSettings({
								serverIp: await getPublicIpWithFallback(),
								instanceOwnerId: user.id,
							});
						}

						if (isSCIMRequest) {
							const membership = await db.query.member.findFirst({
								where: eq(schema.member.userId, user.id),
							});
							if (membership) {
								const defaultRole = await resolveOrganizationDefaultRole(
									membership.organizationId,
								);
								if (defaultRole !== membership.role) {
									await db
										.update(schema.member)
										.set({ role: defaultRole })
										.where(eq(schema.member.id, membership.id));
								}
							}
							return;
						}

						if (!isAdminPresent) {
							const createdOrganization = await db.transaction(async (tx) => {
								const organization = await tx
									.insert(schema.organization)
									.values({
										name: "My Organization",
										ownerId: user.id,
										createdAt: new Date(),
									})
									.returning()
									.then((res) => res[0]);

								await tx.insert(schema.member).values({
									userId: user.id,
									organizationId: organization?.id || "",
									role: "owner",
									createdAt: new Date(),
									isDefault: true, // Mark first organization as default
								});

								return organization;
							});
						} else if (isSSORequest) {
							const providerId = context?.params?.providerId;
							if (!providerId) {
								throw new APIError("BAD_REQUEST", {
									message: "Provider ID is required",
								});
							}
							const provider = await db.query.ssoProvider.findFirst({
								where: eq(schema.ssoProvider.providerId, providerId),
							});

							if (!provider) {
								throw new APIError("BAD_REQUEST", {
									message: "Provider not found",
								});
							}
							const defaultRole = provider.organizationId
								? await resolveOrganizationDefaultRole(provider.organizationId)
								: "member";
							await db.insert(schema.member).values({
								userId: user.id,
								organizationId: provider?.organizationId || "",
								role: defaultRole,
								createdAt: new Date(),
								isDefault: true,
							});
						}
					},
				},
			},
			session: {
				create: {
					before: async (session, context) => {
						// Find the default organization for this user
						// Priority: 1) isDefault=true, 2) most recently created
						const member = await db.query.member.findFirst({
							where: eq(schema.member.userId, session.userId),
							orderBy: [
								desc(schema.member.isDefault),
								desc(schema.member.createdAt),
							],
							with: {
								organization: true,
							},
						});
						const sessionUser =
							context?.path === "/sign-in/email"
								? await db.query.user.findFirst({
										where: eq(schema.user.id, session.userId),
										columns: { twoFactorEnabled: true },
									})
								: undefined;

						const { authMethod, authProviderId } = resolveAuthMethod({
							incoming: session as typeof session & {
								authMethod?: string | null;
								authProviderId?: string | null;
							},
							path: context?.path,
							params: context?.params as Record<string, string> | undefined,
							currentSession: context?.context?.session?.session as
								| { authMethod?: string | null; authProviderId?: string | null }
								| undefined,
							twoFactorEnabled: sessionUser?.twoFactorEnabled,
						});

						return {
							data: {
								...session,
								activeOrganizationId: member?.organization.id,
								authMethod,
								authProviderId,
							},
						};
					},
					after: async (session) => {
						const orgId = (
							session as typeof session & { activeOrganizationId?: string }
						).activeOrganizationId;
						if (!orgId) return;
						const memberRecord = await db.query.member.findFirst({
							where: and(
								eq(schema.member.userId, session.userId),
								eq(schema.member.organizationId, orgId),
							),
							with: { user: true },
						});
						if (!memberRecord) return;
						await createAuditLog({
							organizationId: orgId,
							userId: session.userId,
							userEmail: memberRecord.user.email,
							userRole: memberRecord.role,
							action: "login",
							resourceType: "session",
						});
					},
				},
				delete: {
					after: async (session) => {
						const orgId = (
							session as typeof session & { activeOrganizationId?: string }
						).activeOrganizationId;
						if (!orgId) return;
						const memberRecord = await db.query.member.findFirst({
							where: and(
								eq(schema.member.userId, session.userId),
								eq(schema.member.organizationId, orgId),
							),
							with: { user: true },
						});
						if (!memberRecord) return;
						await createAuditLog({
							organizationId: orgId,
							userId: session.userId,
							userEmail: memberRecord.user.email,
							userRole: memberRecord.role,
							action: "logout",
							resourceType: "session",
						});
					},
				},
			},
		},
		session: {
			expiresIn: 60 * 60 * 24 * 3,
			updateAge: 60 * 60 * 24,
			additionalFields: {
				authMethod: { type: "string", required: false, input: false },
				authProviderId: { type: "string", required: false, input: false },
			},
		},
		user: {
			modelName: "user",
			fields: {
				name: "firstName", // Map better-auth's default 'name' field to 'firstName' column
			},
			additionalFields: {
				role: {
					type: "string",
					// required: true,
					input: false,
				},
				ownerId: {
					type: "string",
					// required: true,
					input: false,
				},
				allowImpersonation: {
					fieldName: "allowImpersonation",
					type: "boolean",
					defaultValue: false,
				},
				lastName: {
					type: "string",
					required: false,
					input: true,
					defaultValue: "",
				},
			},
		},
		plugins: [
			apiKey({
				enableMetadata: true,
				references: "user",
			}),
			sso({ trustEmailVerified: true }),
			scim(),
			twoFactor(),
			passkey(),
			organization({
				ac,
				roles: {
					owner: ownerRole,
					admin: adminRole,
					member: memberRole,
				},
				dynamicAccessControl: {
					enabled: true,
					maximumRolesPerOrganization: 10,
				},
				organizationHooks: {
					beforeRemoveMember: async ({ member, organization }) => {
						await transferGitProvidersToOrganizationOwner(
							member.userId,
							organization.id,
						);
					},
				},
			}),
			admin({ adminRoles: [] }),
		],
	});

const globalForAuth = globalThis as unknown as {
	betterAuthInstance?: ReturnType<typeof createBetterAuth>;
};

if (!globalForAuth.betterAuthInstance) {
	globalForAuth.betterAuthInstance = createBetterAuth();
}

const { handler, api } = globalForAuth.betterAuthInstance;

const _auth = {
	handler,
	createApiKey: api.createApiKey,
	registerSSOProvider: api.registerSSOProvider,
	updateSSOProvider: api.updateSSOProvider,
	generateSCIMToken: api.generateSCIMToken,
	listSCIMProviderConnections: api.listSCIMProviderConnections,
	deleteSCIMProviderConnection: api.deleteSCIMProviderConnection,
	verifyPassword: api.verifyPassword,
	verifyTOTP: api.verifyTOTP,
};

export type AuthType = typeof _auth;
export const auth: AuthType = _auth;

// The OpenAPI handler and the tRPC context both validate the same request;
// without this an API key's usage counters would be consumed twice per call.
const validatedRequests = new WeakMap<
	IncomingMessage,
	ReturnType<typeof resolveRequest>
>();

export const validateRequest = (request: IncomingMessage) => {
	let result = validatedRequests.get(request);
	if (!result) {
		result = resolveRequest(request);
		validatedRequests.set(request, result);
	}
	return result;
};

const resolveRequest = async (request: IncomingMessage) => {
	const apiKey = request.headers["x-api-key"] as string;
	if (apiKey) {
		try {
			const { valid, key, error } = await api.verifyApiKey({
				body: {
					key: apiKey,
				},
			});

			if (error?.code === "RATE_LIMITED" || error?.code === "USAGE_EXCEEDED") {
				const tryAgainIn = (error as { details?: { tryAgainIn?: number } })
					.details?.tryAgainIn;
				return {
					session: null,
					user: null,
					rateLimited: {
						retryAfterSeconds: tryAgainIn ? Math.ceil(tryAgainIn / 1000) : null,
					},
				};
			}

			if (error) {
				throw new Error(error.message?.toString() || "Error verifying API key");
			}
			if (!valid || !key) {
				return {
					session: null,
					user: null,
				};
			}

			const apiKeyRecord = await db.query.apikey.findFirst({
				where: eq(schema.apikey.id, key.id),
				with: {
					user: true,
				},
			});

			if (!apiKeyRecord) {
				return {
					session: null,
					user: null,
				};
			}

			const organizationId = (
				JSON.parse(apiKeyRecord.metadata || "{}") as {
					organizationId?: string;
				}
			).organizationId;

			if (!organizationId) {
				return {
					session: null,
					user: null,
				};
			}

			const member = await db.query.member.findFirst({
				where: and(
					eq(schema.member.userId, apiKeyRecord.user.id),
					eq(schema.member.organizationId, organizationId),
				),
				with: {
					organization: true,
				},
			});

			if (!member) {
				return {
					session: null,
					user: null,
				};
			}

			// When accessing from DB, use actual column names
			const userFromDb = apiKeyRecord.user as typeof apiKeyRecord.user & {
				firstName: string;
				lastName: string;
			};

			const mockSession = {
				session: {
					userId: apiKeyRecord.user.id,
					activeOrganizationId: organizationId || "",
					apiKeyId: apiKeyRecord.id,
					signInBlock: null as SignInBlock,
				},
				user: {
					id: userFromDb.id,
					name: userFromDb.firstName, // Map firstName back to name for better-auth
					email: userFromDb.email,
					emailVerified: userFromDb.emailVerified,
					image: userFromDb.image,
					createdAt: userFromDb.createdAt,
					updatedAt: userFromDb.updatedAt,
					twoFactorEnabled: userFromDb.twoFactorEnabled,
					role: member?.role || "member",
					ownerId: member?.organization.ownerId || apiKeyRecord.user.id,
				},
			};

			return mockSession;
		} catch (error) {
			console.error("Error verifying API key", error);
			return {
				session: null,
				user: null,
			};
		}
	}

	// If no API key, proceed with normal session validation
	const session = await api.getSession({
		headers: new Headers({
			cookie: request.headers.cookie || "",
		}),
	});

	if (!session?.session || !session.user) {
		return {
			session: null,
			user: null,
		};
	}

	let signInBlock: SignInBlock = null;
	if (session?.user) {
		const member = await db.query.member.findFirst({
			where: and(
				eq(schema.member.userId, session.user.id),
				...(session.session.activeOrganizationId
					? [
							eq(
								schema.member.organizationId,
								session.session.activeOrganizationId || "",
							),
						]
					: []),
			),
			orderBy: [desc(schema.member.isDefault), desc(schema.member.createdAt)],
			with: {
				organization: true,
				user: true,
			},
		});

		session.user.role = member?.role || "member";
		session.session.activeOrganizationId = member?.organization.id || "";
		if (member) {
			session.user.ownerId = member.organization.ownerId;
		} else {
			session.user.ownerId = session.user.id;
		}
		if (member) {
			signInBlock = await computeSignInBlock({
				requirement: member.organization.signInRequirement,
				organizationId: member.organization.id,
				user: session.user,
				session: session.session,
				isApiKeyRequest: false,
			});
		}
	}

	return { ...session, session: { ...session.session, signInBlock } };
};
