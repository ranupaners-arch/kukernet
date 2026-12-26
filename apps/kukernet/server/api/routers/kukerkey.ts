import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/server/db";
import { kukerkeyAdminConfig } from "@/server/db/schema";
import {
	getKukerKeyAdminConfig,
	resolveKukerKeyAdminConfig,
} from "@/server/utils/kukerkey-admin";
import { createTRPCRouter, ownerProcedure } from "../trpc";

const sections = [
	"ringkasan",
	"dokumentasi",
	"integrasi",
	"playground",
	"kuota-gratis",
	"paket",
	"user",
	"virtual-keys",
	"model-provider",
	"provider",
	"monitor",
	"pembayaran",
	"usage-margin",
	"request-logs",
	"tiket",
	"marketing",
	"system-logs",
	"pengaturan-sistem",
	"pengaturan",
] as const;

type Json = Record<string, unknown>;

const asRecord = (value: unknown): Json =>
	value && typeof value === "object" && !Array.isArray(value)
		? (value as Json)
		: {};
const asArray = (value: unknown): Json[] =>
	Array.isArray(value) ? value.map(asRecord) : [];
const num = (value: unknown): number =>
	typeof value === "number" && Number.isFinite(value) ? value : 0;
const str = (value: unknown): string =>
	typeof value === "string" ? value : "";
const bool = (value: unknown): boolean => value === true;
const rupiah = (nano: unknown): number => num(nano) / 1e9;

async function fetchPart<T>(
	baseUrl: string,
	apiKey: string,
	path: string,
	parse: (data: unknown) => T,
): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
	try {
		const response = await fetch(`${baseUrl}${path}`, {
			headers: { Authorization: `Bearer ${apiKey}` },
			signal: AbortSignal.timeout(8000),
		});
		if (!response.ok) {
			return {
				ok: false,
				error: `Admin API menjawab HTTP ${response.status} untuk ${path}`,
			};
		}
		return { ok: true, data: parse(await response.json()) };
	} catch (error) {
		const message =
			error instanceof Error && error.name === "TimeoutError"
				? `Admin API tidak menjawab dalam 8 detik untuk ${path}`
				: `Admin API tidak bisa dihubungi untuk ${path}`;
		return { ok: false, error: message };
	}
}

const parseAnalytics = (data: unknown) => {
	const root = asRecord(data);
	const totals = asRecord(root.totals);
	return {
		totals: {
			requests: num(totals.requests),
			errors: num(totals.errors),
			promptTokens: num(totals.prompt_tokens),
			completionTokens: num(totals.completion_tokens),
			revenueIdr: rupiah(totals.revenue_nano),
			upstreamCostIdr: rupiah(totals.upstream_cost_nano),
		},
		series: asArray(root.series).map((row) => ({
			bucket: str(row.bucket),
			requests: num(row.requests),
			revenueIdr: rupiah(row.revenue_nano),
			upstreamCostIdr: rupiah(row.upstream_cost_nano),
			promptTokens: num(row.prompt_tokens),
			completionTokens: num(row.completion_tokens),
		})),
		models: asArray(root.models).map((row) => ({
			slug: str(row.model_slug),
			requests: num(row.requests),
			tokens: num(row.tokens),
			revenueIdr: rupiah(row.revenue_nano),
			upstreamCostIdr: rupiah(row.upstream_cost_nano),
		})),
		users: asArray(root.users).map((row) => ({
			id: str(row.id),
			requests: num(row.requests),
			tokens: num(row.tokens),
			revenueIdr: rupiah(row.revenue_nano),
		})),
	};
};

const parseUsers = (data: unknown) => {
	const items = Array.isArray(data)
		? asArray(data)
		: asArray(asRecord(data).items);
	return items.map((row) => ({
		id: str(row.id),
		name: str(row.name),
		email: str(row.email),
		balanceIdr: rupiah(row.balance_nano),
		createdAt: str(row.created_at),
	}));
};

const parseModels = (data: unknown) => {
	const items = Array.isArray(data)
		? asArray(data)
		: asArray(asRecord(data).items);
	return items
		.filter((row) => bool(row.is_active))
		.map((row) => ({
			slug: str(row.slug),
			name: str(row.name) || str(row.slug),
			providers: Array.isArray(row.providers)
				? row.providers.filter((p): p is string => typeof p === "string")
				: [],
			servable: bool(row.servable),
			isFree: bool(row.is_free),
			zdr: bool(row.zdr),
			uncensored: str(row.slug).includes("uncensored"),
			inputPriceIdr: rupiah(row.prompt_price_nano),
			outputPriceIdr: rupiah(row.completion_price_nano),
		}));
};

const parsePayments = (data: unknown) => {
	const root = asRecord(data);
	return {
		total: num(root.total),
		items: asArray(root.items).map((row) => ({
			orderId: str(row.order_id),
			name: str(row.name),
			email: str(row.email),
			amountIdr: num(row.amount_idr),
			kind: str(row.kind),
			packageName: str(row.package_name),
			method: str(row.method),
			status: str(row.status),
			paidAt: str(row.paid_at),
			createdAt: str(row.created_at),
		})),
	};
};

const itemsOf = (data: unknown): Json[] =>
	Array.isArray(data) ? asArray(data) : asArray(asRecord(data).items);

const parseProviders = (data: unknown) =>
	itemsOf(data).map((row) => ({
		slug: str(row.slug),
		name: str(row.name) || str(row.slug),
		kind: str(row.kind),
		baseUrl: str(row.base_url),
		active: bool(row.is_active),
		activeModels: num(row.active_models),
		keyHint: str(row.api_key_hint),
	}));

const parsePackages = (data: unknown) =>
	itemsOf(data).map((row) => ({
		id: str(row.id),
		name: str(row.name),
		description: str(row.description),
		tokens: num(row.tokens),
		priceIdr: rupiah(row.price_nano),
		validDays: num(row.valid_days),
		active: bool(row.is_active),
		sold: num(row.sold),
		activeHolders: num(row.active_holders),
		maxPerUser: num(row.max_per_user),
		models: Array.isArray(row.models)
			? row.models.filter((m): m is string => typeof m === "string")
			: [],
	}));

const parseVirtualKeys = (data: unknown) =>
	itemsOf(data).map((row) => ({
		id: str(row.id),
		name: str(row.name),
		keyPrefix: str(row.key_prefix),
		ownerName: str(row.user_name),
		ownerEmail: str(row.email),
		status: str(row.status),
		usageIdr: rupiah(row.usage_nano),
		creditLimitIdr: rupiah(row.credit_limit_nano),
		budgetPeriod: str(row.budget_period),
		rpmLimit: num(row.rpm_limit),
		expiresAt: str(row.expires_at),
		lastUsedAt: str(row.last_used_at),
		allowedModels: Array.isArray(row.allowed_models)
			? row.allowed_models.filter((m): m is string => typeof m === "string")
			: [],
	}));

const parseLogs = (data: unknown) =>
	itemsOf(data).map((row) => ({
		id: str(row.id),
		createdAt: str(row.created_at),
		userEmail: str(row.user_email),
		keyName: str(row.api_key_name),
		model: str(row.model_slug),
		provider: str(row.provider_slug),
		statusCode: num(row.status_code),
		promptTokens: num(row.prompt_tokens),
		completionTokens: num(row.completion_tokens),
		revenueIdr: rupiah(row.revenue_nano),
		costIdr: rupiah(row.cost_nano),
		latencyMs: num(row.latency_ms),
		errorType: str(row.error_type),
	}));

const parseTickets = (data: unknown) => {
	const root = asRecord(data);
	return {
		total: num(root.total),
		items: itemsOf(data).map((row) => ({
			id: str(row.id),
			subject: str(row.subject) || str(row.title),
			status: str(row.status),
			priority: str(row.priority),
			category: str(row.category),
			email: str(row.email) || str(row.user_email),
			createdAt: str(row.created_at),
			updatedAt: str(row.updated_at),
		})),
	};
};

const parseMarketing = (
	coupons: unknown,
	announcements: unknown,
	affiliates: unknown,
) => ({
	coupons: itemsOf(coupons).map((row) => ({
		code: str(row.code),
		kind: str(row.kind) || str(row.type),
		value: num(row.value) || num(row.amount_idr),
		active: bool(row.is_active) || bool(row.active),
		used: num(row.used) || num(row.redemptions),
		expiresAt: str(row.expires_at),
	})),
	announcements: itemsOf(announcements).map((row) => ({
		title: str(row.title),
		active: bool(row.is_active) || bool(row.active),
		createdAt: str(row.created_at),
	})),
	affiliates: {
		total: num(asRecord(affiliates).total),
		commissionIdr: rupiah(asRecord(affiliates).total_commission_nano),
		bonusIdr: rupiah(asRecord(affiliates).total_bonus_nano),
	},
});

const parseAudit = (data: unknown) =>
	itemsOf(data).map((row) => ({
		id: str(row.id),
		actorEmail: str(row.actor_email),
		action: str(row.action),
		targetType: str(row.target_type),
		ip: str(row.ip),
		createdAt: str(row.created_at),
	}));

// Pengaturan sistem read-only. Kredensial hanya hint ter-mask dari API,
// isi template email dan username SMTP tidak diteruskan ke client.
const parseSystemSettings = (parts: Record<string, unknown>) => {
	const auth = asRecord(parts.auth);
	const payment = asRecord(parts.payment);
	const branding = asRecord(parts.branding);
	const email = asRecord(parts.email);
	const support = asRecord(parts.support);
	const headless = asRecord(parts.headless);
	const ai = asRecord(parts.ai);
	return {
		auth: {
			emailPassword: bool(auth.email_password_enabled),
			registration: bool(auth.registration_enabled),
			google: bool(auth.google_enabled),
			emailVerification: bool(auth.require_email_verification),
			adminApproval: bool(auth.require_admin_approval),
			blockDisposable: bool(auth.block_disposable_emails),
			blockedDomains: Array.isArray(auth.blocked_email_domains)
				? auth.blocked_email_domains.length
				: 0,
			turnstile: bool(auth.turnstile_enabled),
		},
		payment: {
			enabled: bool(payment.enabled),
			environment: str(payment.environment),
			provider: str(payment.provider),
			method: str(payment.payment_method),
			idrPerUsd: num(payment.idr_per_usd),
			minTopupIdr: num(payment.min_topup_idr),
			maxTopupIdr: num(payment.max_topup_idr),
			liveWebhookUrl: str(asRecord(payment.live).webhook_url),
			sandboxWebhookUrl: str(asRecord(payment.sandbox).webhook_url),
			liveKeyHint: str(asRecord(payment.live).api_key_hint),
			sandboxKeyHint: str(asRecord(payment.sandbox).api_key_hint),
		},
		branding: {
			siteName: str(branding.site_name),
			siteTitle: str(branding.site_title),
			siteUrl: str(branding.site_url),
			timezone: str(branding.timezone),
			language: str(branding.default_language),
		},
		email: {
			provider: str(email.provider),
			enabled: bool(email.enabled),
			senderEmail: str(email.sender_email),
			smtpHost: str(email.smtp_host),
			smtpPort: num(email.smtp_port),
			templates: asArray(email.templates).map((t) => ({
				key: str(t.key),
				subject: str(t.subject),
				enabled: bool(t.enabled),
			})),
		},
		support: {
			email: str(support.email),
			whatsapp: str(support.whatsapp),
			ticketsEnabled: bool(support.tickets_enabled),
		},
		headless: {
			disableFrontend: bool(headless.disable_frontend),
			disableCustomerApi: bool(headless.disable_customer_api),
			disableAdminApi: bool(headless.disable_admin_api),
			currentHost: str(headless.current_host),
		},
		ai: {
			baseUrl: str(ai.base_url),
			keyHint: str(ai.api_key_hint),
			lowBalanceAlert: bool(ai.low_balance_alert),
			lowBalanceUsd: num(ai.low_balance_usd),
		},
	};
};

export const kukerkeyRouter = createTRPCRouter({
	summary: ownerProcedure.query(async ({ ctx }) => {
		const admin = await getKukerKeyAdminConfig(
			ctx.session.activeOrganizationId,
		);
		return {
			module: "kukerkey" as const,
			status: "foundation" as const,
			sections,
			adapterConfigured: Boolean(process.env.KUKERKEY_ADAPTER_URL),
			axonhubConfigured: Boolean(process.env.AXONHUB_BASE_URL),
			sumopodQrisConfigured: Boolean(process.env.SUMOPOD_PAYMENT_API_KEY),
			adminApiConfigured: admin.configured,
			// Info konfigurasi Admin API non-secret saja.
			adminApi: {
				configured: admin.configured,
				baseUrlHost: admin.baseUrlHost,
				source: admin.source,
				adminApiKeyMasked: admin.adminApiKeyMasked,
			},
		};
	}),
	dashboard: ownerProcedure.query(async ({ ctx }) => {
		const admin = await resolveKukerKeyAdminConfig(
			ctx.session.activeOrganizationId,
		);
		const connections = {
			adapterConfigured: Boolean(process.env.KUKERKEY_ADAPTER_URL),
			axonhubConfigured: Boolean(process.env.AXONHUB_BASE_URL),
			sumopodQrisConfigured: Boolean(process.env.SUMOPOD_PAYMENT_API_KEY),
			adminApiConfigured: admin.configured,
			adminApiBaseUrlHost: admin.baseUrlHost,
			adminApiSource: admin.source,
			adminApiKeyMasked: admin.adminApiKeyMasked,
		};
		if (!admin.configured) {
			return {
				configured: false as const,
				sections,
				connections,
				analytics: null,
				users: null,
				models: null,
				payments: null,
				providers: null,
				packages: null,
				virtualKeys: null,
				logs: null,
				tickets: null,
				marketing: null,
				audit: null,
				systemSettings: null,
				errors: {} as Record<string, string>,
			};
		}
		const [
			analytics,
			users,
			models,
			payments,
			providers,
			packages,
			virtualKeys,
			logs,
			tickets,
			coupons,
			announcements,
			affiliates,
			audit,
			setAuth,
			setPayment,
			setBranding,
			setEmail,
			setSupport,
			setHeadless,
			setAi,
		] = await Promise.all([
			fetchPart(admin.baseUrl, admin.adminApiKey, "/analytics", parseAnalytics),
			fetchPart(
				admin.baseUrl,
				admin.adminApiKey,
				"/users?limit=100",
				parseUsers,
			),
			fetchPart(admin.baseUrl, admin.adminApiKey, "/models", parseModels),
			fetchPart(
				admin.baseUrl,
				admin.adminApiKey,
				"/payments?limit=20",
				parsePayments,
			),
			fetchPart(admin.baseUrl, admin.adminApiKey, "/providers", parseProviders),
			fetchPart(admin.baseUrl, admin.adminApiKey, "/packages", parsePackages),
			fetchPart(
				admin.baseUrl,
				admin.adminApiKey,
				"/virtual-keys",
				parseVirtualKeys,
			),
			fetchPart(admin.baseUrl, admin.adminApiKey, "/logs?limit=50", parseLogs),
			fetchPart(admin.baseUrl, admin.adminApiKey, "/tickets", parseTickets),
			fetchPart(admin.baseUrl, admin.adminApiKey, "/coupons", (d) => d),
			fetchPart(admin.baseUrl, admin.adminApiKey, "/announcements", (d) => d),
			fetchPart(admin.baseUrl, admin.adminApiKey, "/affiliates", (d) => d),
			fetchPart(admin.baseUrl, admin.adminApiKey, "/audit", parseAudit),
			fetchPart(admin.baseUrl, admin.adminApiKey, "/settings/auth", (d) => d),
			fetchPart(
				admin.baseUrl,
				admin.adminApiKey,
				"/settings/payment",
				(d) => d,
			),
			fetchPart(
				admin.baseUrl,
				admin.adminApiKey,
				"/settings/branding",
				(d) => d,
			),
			fetchPart(admin.baseUrl, admin.adminApiKey, "/settings/email", (d) => d),
			fetchPart(
				admin.baseUrl,
				admin.adminApiKey,
				"/settings/support",
				(d) => d,
			),
			fetchPart(
				admin.baseUrl,
				admin.adminApiKey,
				"/settings/headless",
				(d) => d,
			),
			fetchPart(admin.baseUrl, admin.adminApiKey, "/settings/ai", (d) => d),
		]);
		const errors: Record<string, string> = {};
		if (!analytics.ok) errors.analytics = analytics.error;
		if (!users.ok) errors.users = users.error;
		if (!models.ok) errors.models = models.error;
		if (!payments.ok) errors.payments = payments.error;
		if (!providers.ok) errors.providers = providers.error;
		if (!packages.ok) errors.packages = packages.error;
		if (!virtualKeys.ok) errors.virtualKeys = virtualKeys.error;
		if (!logs.ok) errors.logs = logs.error;
		if (!tickets.ok) errors.tickets = tickets.error;
		if (!audit.ok) errors.audit = audit.error;
		const settingsParts = {
			auth: setAuth,
			payment: setPayment,
			branding: setBranding,
			email: setEmail,
			support: setSupport,
			headless: setHeadless,
			ai: setAi,
		};
		const settingsOk = Object.values(settingsParts).every((part) => part.ok);
		if (!settingsOk) {
			const failed = Object.entries(settingsParts).find(([, part]) => !part.ok);
			errors.systemSettings =
				failed && !failed[1].ok ? failed[1].error : "Pengaturan belum terbaca";
		}
		return {
			configured: true as const,
			sections,
			connections,
			analytics: analytics.ok ? analytics.data : null,
			users: users.ok ? users.data : null,
			models: models.ok ? models.data : null,
			payments: payments.ok ? payments.data : null,
			providers: providers.ok ? providers.data : null,
			packages: packages.ok ? packages.data : null,
			virtualKeys: virtualKeys.ok ? virtualKeys.data : null,
			logs: logs.ok ? logs.data : null,
			tickets: tickets.ok ? tickets.data : null,
			marketing:
				coupons.ok && announcements.ok && affiliates.ok
					? parseMarketing(coupons.data, announcements.data, affiliates.data)
					: null,
			audit: audit.ok ? audit.data : null,
			systemSettings: settingsOk
				? parseSystemSettings({
						auth: setAuth.ok ? setAuth.data : null,
						payment: setPayment.ok ? setPayment.data : null,
						branding: setBranding.ok ? setBranding.data : null,
						email: setEmail.ok ? setEmail.data : null,
						support: setSupport.ok ? setSupport.data : null,
						headless: setHeadless.ok ? setHeadless.data : null,
						ai: setAi.ok ? setAi.data : null,
					})
				: null,
			errors,
		};
	}),

	adminConfigSave: ownerProcedure
		.input(
			z.object({
				adminApiKey: z.string().trim().max(500).optional(),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			const org = ctx.session.activeOrganizationId;
			const [existing] = await db
				.select()
				.from(kukerkeyAdminConfig)
				.where(eq(kukerkeyAdminConfig.organizationId, org))
				.limit(1);
			const values = {
				// Kosong = pertahankan nilai lama, tidak pernah ditampilkan lagi.
				adminApiKey: input.adminApiKey
					? input.adminApiKey
					: (existing?.adminApiKey ?? null),
				updatedAt: new Date().toISOString(),
			};
			if (existing) {
				await db
					.update(kukerkeyAdminConfig)
					.set(values)
					.where(eq(kukerkeyAdminConfig.id, existing.id));
			} else {
				await db
					.insert(kukerkeyAdminConfig)
					.values({ organizationId: org, ...values });
			}
			const admin = await getKukerKeyAdminConfig(org);
			return {
				configured: admin.configured,
				baseUrlHost: admin.baseUrlHost,
				source: admin.source,
				adminApiKeyMasked: admin.adminApiKeyMasked,
			};
		}),
	adminConfigDelete: ownerProcedure.mutation(async ({ ctx }) => {
		await db
			.delete(kukerkeyAdminConfig)
			.where(
				eq(
					kukerkeyAdminConfig.organizationId,
					ctx.session.activeOrganizationId,
				),
			);
		return { deleted: true as const };
	}),
});
