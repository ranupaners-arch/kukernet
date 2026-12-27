import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { audit } from "@/server/api/utils/audit";
import { db } from "@/server/db";
import { kukerkeyAdminConfig } from "@/server/db/schema";
import {
	adapterRequest,
	getKukerKeyAdapterConfig,
	KukerKeyAdapterError,
	resolveKukerKeyAdapterConfig,
} from "@/server/utils/kukerkey-admin";
import { createTRPCRouter, ownerProcedure } from "../trpc";

// KukerKey di KukerNet. Satu-satunya sumber: adapter router sendiri (user,
// saldo, ledger, paket, kuota, harga jual, dashboard milik sendiri). Sumopod
// hanya upstream model lewat AxonHub dan QRIS pembayaran. Jalur Admin API
// SumoRouter lama sudah dihapus, tidak ada fallback legacy.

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
const numOrNull = (value: unknown): number | null =>
	typeof value === "number" && Number.isFinite(value) ? value : null;
const str = (value: unknown): string =>
	typeof value === "string" ? value : "";
const bool = (value: unknown): boolean => value === true;
const rupiah = (nano: unknown): number => num(nano) / 1e9;
const strArray = (value: unknown): string[] =>
	Array.isArray(value)
		? value.filter((item): item is string => typeof item === "string")
		: [];

// ---------- Parser adapter (sumber utama) ----------

const parseAdapterAnalytics = (data: unknown) => {
	const root = asRecord(data);
	const totals = asRecord(root.totals);
	return {
		totals: {
			requests: num(totals.requests),
			errors: num(totals.errors),
			promptTokens: num(totals.prompt_tokens),
			completionTokens: num(totals.completion_tokens),
			revenueIdr: num(totals.revenue_idr),
			upstreamCostIdr: num(totals.upstream_cost_idr),
			balanceIdr: num(totals.balance_idr),
			playgroundRequests: num(totals.playground_requests),
			playgroundCostIdr: num(totals.playground_cost_idr),
		},
		series: asArray(root.series).map((row) => ({
			bucket: str(row.bucket),
			requests: num(row.requests),
			errors: num(row.errors),
			revenueIdr: num(row.revenue_idr),
			upstreamCostIdr: num(row.upstream_cost_idr),
			promptTokens: num(row.prompt_tokens),
			completionTokens: num(row.completion_tokens),
		})),
		models: asArray(root.models).map((row) => ({
			slug: str(row.slug),
			requests: num(row.requests),
			tokens: num(row.tokens),
			errors: num(row.errors),
			revenueIdr: num(row.revenue_idr),
			upstreamCostIdr: num(row.upstream_cost_idr),
		})),
		users: asArray(root.users).map((row) => ({
			id: str(row.id),
			name: str(row.name),
			email: str(row.email),
			requests: num(row.requests),
			tokens: num(row.tokens),
			revenueIdr: num(row.revenue_idr),
			upstreamCostIdr: num(row.upstream_cost_idr),
		})),
	};
};

const parseAdapterUsers = (data: unknown) =>
	asArray(data).map((row) => ({
		id: str(row.id),
		name: str(row.name),
		email: str(row.email),
		balanceIdr: num(row.balance_idr),
		createdAt: str(row.created_at),
		disabled: bool(row.disabled),
		keys: num(row.keys),
		requests: num(row.requests),
		tokens: num(row.tokens),
		revenueIdr: num(row.revenue_idr),
		activePackages: num(row.active_packages),
	}));

const parseAdapterModels = (data: unknown) =>
	asArray(data).map((row) => ({
		slug: str(row.slug),
		name: str(row.name) || str(row.slug),
		providers: strArray(row.providers),
		active: row.active !== false,
		servable: row.active !== false && bool(row.cost_known),
		isFree: bool(row.is_free),
		zdr: bool(row.zdr),
		uncensored: bool(row.uncensored),
		markupPercent: numOrNull(row.markup_percent),
		costInputIdr: numOrNull(row.cost_input_idr_per_million),
		costOutputIdr: numOrNull(row.cost_output_idr_per_million),
		costCacheIdr: numOrNull(row.cost_cache_idr_per_million),
		sellCacheIdr: numOrNull(row.sell_cache_idr_per_million),
		inputPriceIdr: num(row.sell_input_idr_per_million),
		outputPriceIdr: num(row.sell_output_idr_per_million),
		upstreamSellInputIdr: numOrNull(row.upstream_sell_input_idr_per_million),
		costKnown: bool(row.cost_known),
		description: str(row.description),
		contextLength: numOrNull(row.context_length),
		mode: str(row.mode) || "chat",
		supportsReasoning: bool(row.supports_reasoning),
		supportsVision: bool(row.supports_vision),
		offpeakInputIdr: numOrNull(row.offpeak_input_idr_per_million),
		offpeakOutputIdr: numOrNull(row.offpeak_output_idr_per_million),
		offpeakCacheIdr: numOrNull(row.offpeak_cache_idr_per_million),
		offpeakSchedule:
			row.offpeak_schedule && typeof row.offpeak_schedule === "object"
				? (row.offpeak_schedule as Record<string, unknown>)
				: null,
		discountLabel: str(row.discount_label),
		discountOn: strArray(row.discount_on),
		override: (() => {
			const o = asRecord(row.override);
			return {
				name: str(o.name),
				description: str(o.description),
				reasoning: str(o.reasoning),
				vision: str(o.vision),
				mode: str(o.mode),
				contextLength: numOrNull(o.context_length),
			};
		})(),
	}));

const parseAdapterProviders = (data: unknown) =>
	asArray(data).map((row) => ({
		slug: str(row.slug),
		name: str(row.name) || str(row.slug),
		kind: str(row.type),
		baseUrl: str(row.base_url),
		active: row.enabled !== false,
		activeModels: num(row.active_models),
		keyHint: str(row.api_key_env),
		status: str(row.status),
		priority: num(row.priority),
		keyConfigured: bool(row.key_configured),
		note: str(row.note),
		models: asArray(row.models).map((model) => ({
			slug: str(model.slug),
			upstreamModel: str(model.upstream_model),
			isFree: bool(model.is_free),
			costInputIdr: numOrNull(model.cost_input_idr_per_million),
			costOutputIdr: numOrNull(model.cost_output_idr_per_million),
			sellInputIdr: numOrNull(model.sell_input_idr_per_million),
			sellOutputIdr: numOrNull(model.sell_output_idr_per_million),
		})),
	}));

const parseAdapterPackages = (data: unknown) =>
	asArray(data).map((row) => ({
		id: str(row.id),
		name: str(row.name),
		description: str(row.description),
		tokens: num(row.tokens),
		priceIdr: num(row.price_idr),
		validDays: num(row.valid_days),
		active: bool(row.active),
		sold: num(row.sold),
		activeHolders: num(row.active_holders),
		maxPerUser: num(row.max_per_user),
		models: strArray(row.models),
	}));

const parseAdapterVirtualKeys = (data: unknown) =>
	asArray(data).map((row) => ({
		id: str(row.id),
		name: str(row.name),
		keyPrefix: str(row.key_prefix),
		ownerName: str(row.owner_name),
		ownerEmail: str(row.owner_email),
		status: str(row.status),
		usageIdr: num(row.usage_idr),
		creditLimitIdr: numOrNull(row.credit_limit_idr),
		budgetPeriod: str(row.budget_period),
		rpmLimit: num(row.rpm_limit),
		expiresAt: str(row.expires_at),
		lastUsedAt: str(row.last_used_at),
		allowedModels: strArray(row.allowed_models),
		requests: num(row.requests),
	}));

const parseAdapterPayments = (data: unknown) => {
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
			environment: str(row.environment),
			feeIdr: numOrNull(row.fee_idr),
			netAmountIdr: numOrNull(row.net_amount_idr),
		})),
	};
};

const parseAdapterLogs = (data: unknown) =>
	asArray(data).map((row) => ({
		id: str(row.id),
		createdAt: str(row.created_at),
		userEmail: str(row.user_email),
		keyName: str(row.api_key_name),
		model: str(row.model_slug),
		provider: str(row.source),
		statusCode: num(row.status_code),
		promptTokens: num(row.prompt_tokens),
		completionTokens: num(row.completion_tokens),
		revenueIdr: num(row.revenue_idr),
		costIdr: num(row.upstream_cost_idr),
		latencyMs: num(row.latency_ms),
		ttftMs: numOrNull(row.ttft_ms),
		errorType: str(row.error_type),
		totalTokens: num(row.total_tokens),
	}));

const parseAdapterTickets = (data: unknown) => {
	const root = asRecord(data);
	return {
		total: num(root.total),
		items: asArray(root.items).map((row) => ({
			id: str(row.id),
			subject: str(row.subject),
			status: str(row.status),
			priority: str(row.priority),
			category: str(row.category),
			email: str(row.email),
			createdAt: str(row.created_at),
			updatedAt: str(row.updated_at),
			messages: asArray(row.messages).map((message) => ({
				author: str(message.author),
				body: str(message.body),
				createdAt: str(message.created_at),
			})),
		})),
	};
};

const parseAdapterMarketing = (data: unknown) => {
	const root = asRecord(data);
	return {
		coupons: asArray(root.coupons).map((row) => ({
			code: str(row.code),
			kind: str(row.kind),
			value: num(row.value_idr),
			active: bool(row.active),
			used: num(row.redemptions),
			maxRedemptions: num(row.max_redemptions),
			expiresAt: str(row.expires_at),
		})),
		announcements: asArray(root.announcements).map((row) => ({
			id: str(row.id),
			title: str(row.title),
			body: str(row.body),
			active: bool(row.active),
			createdAt: str(row.created_at),
		})),
		affiliates: (() => {
			const affiliate = asRecord(root.affiliate);
			const totals = asRecord(affiliate.totals);
			return {
				total: num(totals.affiliates),
				commissionIdr: num(totals.pending_idr) + num(totals.paid_idr),
				bonusIdr: 0,
				clicks: num(totals.clicks),
				registrants: num(totals.registrants),
				pendingIdr: num(totals.pending_idr),
				paidIdr: num(totals.paid_idr),
				withdrawalsPending: num(totals.withdrawals_pending),
				items: asArray(affiliate.items).map((row) => ({
					name: str(row.name),
					email: str(row.email),
					code: str(row.code),
					clicks: num(row.clicks),
					registrants: num(row.registrants),
					availableIdr: num(row.available_idr),
					pendingIdr: num(row.pending_idr),
					paidIdr: num(row.paid_idr),
				})),
			};
		})(),
	};
};

const parseAdapterAudit = (data: unknown) =>
	asArray(data).map((row) => ({
		id: str(row.id),
		actorEmail: str(row.actor),
		action: str(row.action),
		targetType: str(row.target),
		detail:
			row.detail && typeof row.detail === "object"
				? JSON.stringify(row.detail)
				: str(row.detail),
		ip: str(row.ip),
		createdAt: str(row.created_at),
	}));

const parseAdapterFreeQuota = (data: unknown) => {
	const root = asRecord(data);
	const config = asRecord(root.config);
	return {
		config: {
			enabled: config.enabled !== false,
			dailyTokens: num(config.daily_tokens),
			trialDays: num(config.trial_days),
			modelSlugs: strArray(config.model_slugs),
		},
		users: asArray(root.users).map((row) => ({
			id: str(row.id),
			email: str(row.email),
			name: str(row.name),
			createdAt: str(row.created_at),
			eligible: bool(row.eligible),
			usedToday: num(row.used_today),
			remainingToday: num(row.remaining_today),
			daysLeft: num(row.days_left),
		})),
	};
};

const parseAdapterMonitor = (data: unknown) => {
	const root = asRecord(data);
	return {
		gatewayStatus: str(root.gateway_status),
		channels: asArray(root.channels).map((row) => ({
			id: str(row.id),
			name: str(row.name),
			type: str(row.type),
			baseUrl: str(row.base_url),
			status: str(row.status),
			models: strArray(row.models),
		})),
		channelsError: str(root.channels_error),
		models: asArray(root.models).map((row) => ({
			slug: str(row.slug),
			providers: strArray(row.providers),
			requests7d: num(row.requests_7d),
			errors7d: num(row.errors_7d),
			errorRate7d: numOrNull(row.error_rate_7d),
			avgLatencyMs: numOrNull(row.avg_latency_ms),
			lastStatus: numOrNull(row.last_status),
			lastAt: str(row.last_at),
			lastSource: str(row.last_source),
			buckets24h: asArray(row.buckets_24h).map((b) => ({
				requests: num(b.requests),
				errors: num(b.errors),
			})),
			health: str(row.health),
		})),
		basis: str(root.basis),
	};
};

const parseAdapterSettings = (data: unknown) => {
	const root = asRecord(data);
	const freeQuota = asRecord(root.free_quota);
	const catalog = asRecord(root.catalog);
	const payment = asRecord(root.payment);
	const playground = asRecord(root.playground);
	return {
		freeQuota: {
			enabled: freeQuota.enabled !== false,
			dailyTokens: num(freeQuota.daily_tokens),
			trialDays: num(freeQuota.trial_days),
		},
		defaultMarkupPercent: num(root.default_markup_percent),
		catalog: {
			source: str(catalog.source),
			generatedAt: str(catalog.generated_at),
			models: num(catalog.models),
			activeModels: num(catalog.active_models),
			missingCost: num(catalog.missing_cost),
		},
		payment: {
			provider: str(payment.provider),
			method: str(payment.method),
			environment: str(payment.environment),
			configured: bool(payment.configured),
			minTopupIdr: num(payment.min_topup_idr),
			maxTopupIdr: num(payment.max_topup_idr),
		},
		playgroundConfigured: bool(playground.configured),
		boundary: str(root.boundary),
	};
};

const parseAdapterSecurity = (data: unknown) => {
	const root = asRecord(data);
	const config = asRecord(root.config);
	return {
		eventsTotal: num(root.events_total),
		byType: Object.fromEntries(
			Object.entries(asRecord(root.by_type)).map(([key, value]) => [
				key,
				num(value),
			]),
		) as Record<string, number>,
		blockedIps: asArray(root.blocked_ips).map((row) => ({
			ip: str(row.ip),
			until: str(row.until),
		})),
		honeypotPaths: strArray(root.honeypot_paths),
		config: {
			ipPerMinute: num(config.ip_per_minute),
			authFailuresPer10m: num(config.auth_failures_per_10m),
			adminFailuresPer10m: num(config.admin_failures_per_10m),
			blockMinutes: num(config.block_minutes),
			adminIpAllowlistActive: bool(config.admin_ip_allowlist_active),
		},
		recent: asArray(root.recent).map((row) => ({
			id: str(row.id),
			type: str(row.type),
			ip: str(row.ip),
			path: str(row.path),
			method: str(row.method),
			createdAt: str(row.created_at),
		})),
	};
};

const parseAdapterDashboard = (data: unknown) => {
	const root = asRecord(data);
	return {
		analytics: parseAdapterAnalytics(root.analytics),
		users: parseAdapterUsers(root.users),
		models: parseAdapterModels(root.models),
		providers: parseAdapterProviders(root.providers),
		packages: parseAdapterPackages(root.packages),
		virtualKeys: parseAdapterVirtualKeys(root.virtual_keys),
		payments: parseAdapterPayments(root.payments),
		logs: parseAdapterLogs(root.logs),
		tickets: parseAdapterTickets(root.tickets),
		marketing: parseAdapterMarketing(root.marketing),
		audit: parseAdapterAudit(root.audit),
		freeQuota: parseAdapterFreeQuota(root.free_quota),
		monitor: parseAdapterMonitor(root.monitor),
		settings: parseAdapterSettings(root.settings),
		security: root.security ? parseAdapterSecurity(root.security) : null,
		excludedProviders: asArray(root.excluded_providers).map((row) => ({
			slug: str(row.slug),
			reason: str(row.reason),
		})),
	};
};

type AdapterDashboard = ReturnType<typeof parseAdapterDashboard>;

// ---------- Dashboard ----------

async function connectionsFor(organizationId: string) {
	const adapter = await getKukerKeyAdapterConfig(organizationId);
	return {
		adapterConfigured: adapter.configured,
		adapterUrlHost: adapter.baseUrlHost,
		adapterSource: adapter.source,
		adapterTokenMasked: adapter.tokenMasked,
		axonhubConfigured: Boolean(process.env.AXONHUB_BASE_URL),
		sumopodQrisConfigured: Boolean(process.env.SUMOPOD_PAYMENT_API_KEY),
	};
}

type Connections = Awaited<ReturnType<typeof connectionsFor>>;

const emptyDashboard = (connections: Connections) => ({
	configured: false as const,
	source: null as "adapter" | null,
	sections,
	connections,
	analytics: null as AdapterDashboard["analytics"] | null,
	users: null as AdapterDashboard["users"] | null,
	models: null as AdapterDashboard["models"] | null,
	providers: null as AdapterDashboard["providers"] | null,
	packages: null as AdapterDashboard["packages"] | null,
	virtualKeys: null as AdapterDashboard["virtualKeys"] | null,
	payments: null as AdapterDashboard["payments"] | null,
	logs: null as AdapterDashboard["logs"] | null,
	tickets: null as AdapterDashboard["tickets"] | null,
	marketing: null as AdapterDashboard["marketing"] | null,
	audit: null as AdapterDashboard["audit"] | null,
	freeQuota: null as AdapterDashboard["freeQuota"] | null,
	monitor: null as AdapterDashboard["monitor"] | null,
	settings: null as AdapterDashboard["settings"] | null,
	security: null as AdapterDashboard["security"],
	excludedProviders: [] as AdapterDashboard["excludedProviders"],
	errors: {} as Record<string, string>,
});

// Semua mutasi dashboard ke adapter sendiri.
async function adapterMutation<T>(
	ctx: {
		session: { activeOrganizationId: string };
		user: { id: string; email: string; role: string };
	},
	method: string,
	path: string,
	body: unknown,
	auditEvent: {
		action: "create" | "update" | "delete" | "run";
		resourceType: "user" | "settings" | "ai" | "service";
		resourceId?: string;
		resourceName?: string;
		metadata?: Record<string, unknown>;
	},
): Promise<T> {
	try {
		const result = await adapterRequest<T>(
			ctx.session.activeOrganizationId,
			ctx.user.email,
			method,
			path,
			body,
		);
		await audit(ctx, auditEvent);
		return result;
	} catch (error) {
		if (error instanceof KukerKeyAdapterError) {
			throw new TRPCError({
				code:
					error.status === 404
						? "NOT_FOUND"
						: error.status === 409
							? "CONFLICT"
							: error.status === 400
								? "BAD_REQUEST"
								: "INTERNAL_SERVER_ERROR",
				message: error.message,
			});
		}
		throw error;
	}
}

// Bagian dashboard per section admin: hanya endpoint yang dipakai section
// aktif yang diambil, bukan seluruh /api/admin/dashboard.
const dashboardParts = [
	"ringkasan",
	"usage",
	"user",
	"virtual-keys",
	"model",
	"provider",
	"paket",
	"pembayaran",
	"request-logs",
	"tiket",
	"marketing",
	"system-logs",
	"pengaturan-sistem",
	"kuota-gratis",
	"monitor",
	"playground",
	"none",
] as const;
type DashboardPart = (typeof dashboardParts)[number];

const itemsOf = (data: unknown) => asArray(asRecord(data).items);

async function fetchDashboardPart(
	organizationId: string,
	email: string,
	part: DashboardPart,
): Promise<Partial<AdapterDashboard>> {
	const get = <T>(path: string) =>
		adapterRequest<T>(organizationId, email, "GET", path);
	switch (part) {
		case "none":
			return {};
		case "ringkasan": {
			const [analytics, users, models, payments] = await Promise.all([
				get("/api/admin/analytics"),
				get("/api/admin/users"),
				get("/api/admin/models"),
				get("/api/admin/payments"),
			]);
			return {
				analytics: parseAdapterAnalytics(analytics),
				users: parseAdapterUsers(itemsOf(users)),
				models: parseAdapterModels(itemsOf(models)),
				payments: parseAdapterPayments(payments),
			};
		}
		case "usage":
			return {
				analytics: parseAdapterAnalytics(await get("/api/admin/analytics")),
			};
		case "user": {
			const [users, analytics] = await Promise.all([
				get("/api/admin/users"),
				get("/api/admin/analytics"),
			]);
			return {
				users: parseAdapterUsers(itemsOf(users)),
				analytics: parseAdapterAnalytics(analytics),
			};
		}
		case "virtual-keys":
			return {
				virtualKeys: parseAdapterVirtualKeys(
					itemsOf(await get("/api/admin/virtual-keys")),
				),
			};
		case "model":
			return {
				models: parseAdapterModels(itemsOf(await get("/api/admin/models"))),
			};
		case "provider": {
			const data = asRecord(await get("/api/admin/providers"));
			return {
				providers: parseAdapterProviders(asArray(data.items)),
				excludedProviders: asArray(data.excluded).map((row) => ({
					slug: str(row.slug),
					reason: str(row.reason),
				})),
			};
		}
		case "paket":
			return {
				packages: parseAdapterPackages(
					itemsOf(await get("/api/admin/packages")),
				),
			};
		case "pembayaran":
			return {
				payments: parseAdapterPayments(await get("/api/admin/payments")),
			};
		case "request-logs":
			return { logs: parseAdapterLogs(itemsOf(await get("/api/admin/logs"))) };
		case "tiket":
			return { tickets: parseAdapterTickets(await get("/api/admin/tickets")) };
		case "marketing": {
			const [coupons, announcements, affiliate] = await Promise.all([
				get("/api/admin/coupons"),
				get("/api/admin/announcements"),
				get("/api/admin/affiliates"),
			]);
			return {
				marketing: parseAdapterMarketing({
					coupons: itemsOf(coupons),
					announcements: itemsOf(announcements),
					affiliate,
				}),
			};
		}
		case "system-logs": {
			const [auditRows, security] = await Promise.all([
				get("/api/admin/audit"),
				get("/api/admin/security").catch(() => null),
			]);
			return {
				audit: parseAdapterAudit(itemsOf(auditRows)),
				security: security ? parseAdapterSecurity(security) : null,
			};
		}
		case "pengaturan-sistem":
			return {
				settings: parseAdapterSettings(await get("/api/admin/settings")),
			};
		case "kuota-gratis":
			return {
				freeQuota: parseAdapterFreeQuota(await get("/api/admin/free-quota")),
			};
		case "monitor": {
			const [monitor, analytics, logs] = await Promise.all([
				get("/api/admin/monitor"),
				get("/api/admin/analytics"),
				get("/api/admin/logs"),
			]);
			return {
				monitor: parseAdapterMonitor(monitor),
				analytics: parseAdapterAnalytics(analytics),
				logs: parseAdapterLogs(itemsOf(logs)),
			};
		}
		case "playground": {
			const [models, settings] = await Promise.all([
				get("/api/admin/models"),
				get("/api/admin/settings"),
			]);
			return {
				models: parseAdapterModels(itemsOf(models)),
				settings: parseAdapterSettings(settings),
			};
		}
	}
}

export const kukerkeyRouter = createTRPCRouter({
	summary: ownerProcedure.query(async ({ ctx }) => {
		const connections = await connectionsFor(ctx.session.activeOrganizationId);
		return {
			module: "kukerkey" as const,
			status: connections.adapterConfigured
				? ("adapter" as const)
				: ("foundation" as const),
			sections,
			adapterConfigured: connections.adapterConfigured,
			axonhubConfigured: connections.axonhubConfigured,
			sumopodQrisConfigured: connections.sumopodQrisConfigured,
			adapter: {
				configured: connections.adapterConfigured,
				baseUrlHost: connections.adapterUrlHost,
				source: connections.adapterSource,
				tokenMasked: connections.adapterTokenMasked,
			},
		};
	}),

	dashboard: ownerProcedure
		.input(z.object({ part: z.enum(dashboardParts).optional() }).optional())
		.query(async ({ ctx, input }) => {
			const organizationId = ctx.session.activeOrganizationId;
			const connections = await connectionsFor(organizationId);
			const adapter = await resolveKukerKeyAdapterConfig(organizationId);
			if (!adapter.configured) return emptyDashboard(connections);
			try {
				// Tanpa part: dashboard penuh (pemanggil lama). Dengan part:
				// hanya data section aktif.
				const parsed = input?.part
					? await fetchDashboardPart(organizationId, ctx.user.email, input.part)
					: parseAdapterDashboard(
							await adapterRequest<unknown>(
								organizationId,
								ctx.user.email,
								"GET",
								"/api/admin/dashboard",
							),
						);
				return {
					...emptyDashboard(connections),
					configured: true as const,
					source: "adapter" as const,
					...parsed,
				};
			} catch (error) {
				const message =
					error instanceof KukerKeyAdapterError
						? error.message
						: "KukerKey tidak bisa dihubungi";
				return {
					...emptyDashboard(connections),
					configured: true as const,
					source: "adapter" as const,
					errors: { adapter: message },
				};
			}
		}),

	// ---------- Mutasi adapter (owner-only, dialog konfirmasi di UI) ----------

	userCredit: ownerProcedure
		.input(
			z.object({
				userId: z.string().min(1),
				deltaIdr: z
					.number()
					.finite()
					.refine((value) => value !== 0),
				note: z.string().max(500).optional(),
			}),
		)
		.mutation(async ({ input, ctx }) =>
			adapterMutation(
				ctx,
				"POST",
				`/api/admin/users/${encodeURIComponent(input.userId)}/credit`,
				{ delta_idr: input.deltaIdr, note: input.note || "" },
				{
					action: "update",
					resourceType: "user",
					resourceId: input.userId,
					resourceName: "kukerkey-balance",
					metadata: { deltaIdr: input.deltaIdr, note: input.note || "" },
				},
			),
		),

	userStatus: ownerProcedure
		.input(z.object({ userId: z.string().min(1), disabled: z.boolean() }))
		.mutation(async ({ input, ctx }) =>
			adapterMutation(
				ctx,
				"POST",
				`/api/admin/users/${encodeURIComponent(input.userId)}/status`,
				{ disabled: input.disabled },
				{
					action: "update",
					resourceType: "user",
					resourceId: input.userId,
					resourceName: input.disabled
						? "kukerkey-user-disable"
						: "kukerkey-user-enable",
				},
			),
		),

	modelUpdate: ownerProcedure
		.input(
			z.object({
				slug: z.string().min(1),
				active: z.boolean().optional(),
				markupPercent: z.number().min(0).max(1000).optional(),
				promptPriceIdrPerMillion: z.number().min(0).optional(),
				completionPriceIdrPerMillion: z.number().min(0).optional(),
				cachePriceIdrPerMillion: z.number().min(0).nullable().optional(),
				clearPrices: z.boolean().optional(),
				name: z.string().max(200).optional(),
				description: z.string().max(2000).optional(),
				reasoning: z.enum(["auto", "on", "off"]).optional(),
				vision: z.enum(["auto", "on", "off"]).optional(),
				mode: z.enum(["auto", "chat", "embedding", "decision"]).optional(),
				contextLength: z.number().int().min(0).nullable().optional(),
				offpeakPromptPriceIdrPerMillion: z
					.number()
					.min(0)
					.nullable()
					.optional(),
				offpeakCompletionPriceIdrPerMillion: z
					.number()
					.min(0)
					.nullable()
					.optional(),
				offpeakCachePriceIdrPerMillion: z.number().min(0).nullable().optional(),
				offpeakSchedule: z
					.record(z.string(), z.unknown())
					.nullable()
					.optional(),
				discountLabel: z.string().max(24).optional(),
				discountOn: z.array(z.enum(["input", "output", "cache"])).optional(),
			}),
		)
		.mutation(async ({ input, ctx }) =>
			adapterMutation(
				ctx,
				"PUT",
				`/api/admin/models/${encodeURIComponent(input.slug)}`,
				{
					active: input.active,
					markup_percent: input.markupPercent,
					prompt_price_idr_per_million: input.promptPriceIdrPerMillion,
					completion_price_idr_per_million: input.completionPriceIdrPerMillion,
					cache_read_price_idr_per_million: input.cachePriceIdrPerMillion,
					clear_prices: input.clearPrices,
					name: input.name,
					description: input.description,
					reasoning: input.reasoning,
					vision: input.vision,
					mode: input.mode,
					context_length: input.contextLength,
					offpeak_prompt_price_idr_per_million:
						input.offpeakPromptPriceIdrPerMillion,
					offpeak_completion_price_idr_per_million:
						input.offpeakCompletionPriceIdrPerMillion,
					offpeak_cache_read_price_idr_per_million:
						input.offpeakCachePriceIdrPerMillion,
					offpeak_schedule: input.offpeakSchedule,
					discount_label: input.discountLabel,
					discount_on: input.discountOn,
				},
				{
					action: "update",
					resourceType: "ai",
					resourceId: input.slug,
					resourceName: "kukerkey-model",
					metadata: {
						active: input.active,
						markupPercent: input.markupPercent,
					},
				},
			),
		),

	// Markup massal ala SumoRouter: harga jual = modal + percent untuk
	// semua model bermodal diketahui; onlyUnpriced hanya yang belum ada harga.
	modelMarkup: ownerProcedure
		.input(
			z.object({
				percent: z.number().min(-100).max(10000),
				onlyUnpriced: z.boolean().optional(),
			}),
		)
		.mutation(async ({ input, ctx }) =>
			adapterMutation(
				ctx,
				"POST",
				"/api/admin/models/markup",
				{ percent: input.percent, only_unpriced: input.onlyUnpriced ?? false },
				{
					action: "update",
					resourceType: "ai",
					resourceId: "kukerkey-models",
					resourceName: "kukerkey-model-markup",
					metadata: {
						percent: input.percent,
						onlyUnpriced: input.onlyUnpriced ?? false,
					},
				},
			),
		),

	// Sinkron katalog: adapter sendiri membaca channel AxonHub aktif dan
	// memperbarui ketersediaan model; harga katalog dipertahankan.
	modelSyncFromUpstream: ownerProcedure
		.input(z.object({ markupPercent: z.number().min(0).max(1000).optional() }))
		.mutation(async ({ input, ctx }) =>
			adapterMutation(
				ctx,
				"POST",
				"/api/admin/models/sync",
				{ markup_percent: input.markupPercent },
				{
					action: "update",
					resourceType: "ai",
					resourceName: "kukerkey-catalog-sync",
					metadata: { markupPercent: input.markupPercent },
				},
			),
		),

	providerSettings: ownerProcedure
		.input(
			z.object({
				slug: z.string().min(1),
				priority: z.number().int().min(1).max(999).optional(),
				enabled: z.boolean().optional(),
			}),
		)
		.mutation(async ({ input, ctx }) =>
			adapterMutation(
				ctx,
				"POST",
				`/api/admin/providers/${encodeURIComponent(input.slug)}/settings`,
				{ priority: input.priority, enabled: input.enabled },
				{
					action: "update",
					resourceType: "ai",
					resourceId: input.slug,
					resourceName: "kukerkey-provider",
					metadata: { priority: input.priority, enabled: input.enabled },
				},
			),
		),

	providerProvision: ownerProcedure
		.input(z.object({ slug: z.string().min(1) }))
		.mutation(async ({ input, ctx }) =>
			adapterMutation(
				ctx,
				"POST",
				`/api/admin/providers/${encodeURIComponent(input.slug)}/provision`,
				{},
				{
					action: "create",
					resourceType: "ai",
					resourceId: input.slug,
					resourceName: "kukerkey-provider-channel",
				},
			),
		),

	packageUpsert: ownerProcedure
		.input(
			z.object({
				id: z.string().min(1).max(80),
				name: z.string().max(120).optional(),
				description: z.string().max(500).optional(),
				tokens: z.number().int().min(0).optional(),
				priceIdr: z.number().int().min(0).optional(),
				validDays: z.number().int().min(1).optional(),
				models: z.array(z.string()).optional(),
				maxPerUser: z.number().int().min(0).optional(),
				active: z.boolean().optional(),
			}),
		)
		.mutation(async ({ input, ctx }) =>
			adapterMutation(
				ctx,
				"PUT",
				`/api/admin/packages/${encodeURIComponent(input.id)}`,
				{
					name: input.name,
					description: input.description,
					tokens: input.tokens,
					price_idr: input.priceIdr,
					valid_days: input.validDays,
					models: input.models,
					max_per_user: input.maxPerUser,
					active: input.active,
				},
				{
					action: "update",
					resourceType: "service",
					resourceId: input.id,
					resourceName: "kukerkey-package",
					metadata: { priceIdr: input.priceIdr, active: input.active },
				},
			),
		),

	couponCreate: ownerProcedure
		.input(
			z.object({
				code: z.string().min(3).max(40),
				valueIdr: z.number().int().min(1).max(10_000_000),
				maxRedemptions: z.number().int().min(0).optional(),
				expiresAt: z.string().optional(),
			}),
		)
		.mutation(async ({ input, ctx }) =>
			adapterMutation(
				ctx,
				"POST",
				"/api/admin/coupons",
				{
					code: input.code,
					value_idr: input.valueIdr,
					max_redemptions: input.maxRedemptions,
					expires_at: input.expiresAt || null,
				},
				{
					action: "create",
					resourceType: "service",
					resourceId: input.code.toUpperCase(),
					resourceName: "kukerkey-coupon",
					metadata: { valueIdr: input.valueIdr },
				},
			),
		),

	couponStatus: ownerProcedure
		.input(z.object({ code: z.string().min(1), active: z.boolean() }))
		.mutation(async ({ input, ctx }) =>
			adapterMutation(
				ctx,
				"POST",
				`/api/admin/coupons/${encodeURIComponent(input.code)}/status`,
				{ active: input.active },
				{
					action: "update",
					resourceType: "service",
					resourceId: input.code,
					resourceName: "kukerkey-coupon",
				},
			),
		),

	announcementCreate: ownerProcedure
		.input(
			z.object({
				title: z.string().min(1).max(200),
				body: z.string().min(1).max(4000),
			}),
		)
		.mutation(async ({ input, ctx }) =>
			adapterMutation(
				ctx,
				"POST",
				"/api/admin/announcements",
				{ title: input.title, body: input.body },
				{
					action: "create",
					resourceType: "service",
					resourceName: "kukerkey-announcement",
					metadata: { title: input.title },
				},
			),
		),

	announcementStatus: ownerProcedure
		.input(z.object({ id: z.string().min(1), active: z.boolean() }))
		.mutation(async ({ input, ctx }) =>
			adapterMutation(
				ctx,
				"POST",
				`/api/admin/announcements/${encodeURIComponent(input.id)}/status`,
				{ active: input.active },
				{
					action: "update",
					resourceType: "service",
					resourceId: input.id,
					resourceName: "kukerkey-announcement",
				},
			),
		),

	ticketReply: ownerProcedure
		.input(
			z.object({ id: z.string().min(1), body: z.string().min(1).max(4000) }),
		)
		.mutation(async ({ input, ctx }) =>
			adapterMutation(
				ctx,
				"POST",
				`/api/admin/tickets/${encodeURIComponent(input.id)}/reply`,
				{ body: input.body },
				{
					action: "update",
					resourceType: "service",
					resourceId: input.id,
					resourceName: "kukerkey-ticket-reply",
				},
			),
		),

	ticketStatus: ownerProcedure
		.input(
			z.object({
				id: z.string().min(1),
				status: z.enum(["open", "answered", "closed"]),
			}),
		)
		.mutation(async ({ input, ctx }) =>
			adapterMutation(
				ctx,
				"POST",
				`/api/admin/tickets/${encodeURIComponent(input.id)}/status`,
				{ status: input.status },
				{
					action: "update",
					resourceType: "service",
					resourceId: input.id,
					resourceName: "kukerkey-ticket-status",
					metadata: { status: input.status },
				},
			),
		),

	paymentCheck: ownerProcedure
		.input(z.object({ orderId: z.string().min(1) }))
		.mutation(async ({ input, ctx }) => {
			try {
				return await adapterRequest<Record<string, unknown>>(
					ctx.session.activeOrganizationId,
					ctx.user.email,
					"GET",
					`/api/admin/payments/${encodeURIComponent(input.orderId)}/check`,
				);
			} catch (error) {
				if (error instanceof KukerKeyAdapterError) {
					throw new TRPCError({
						code: error.status === 404 ? "NOT_FOUND" : "INTERNAL_SERVER_ERROR",
						message: error.message,
					});
				}
				throw error;
			}
		}),

	paymentMarkPaid: ownerProcedure
		.input(
			z.object({
				orderId: z.string().min(1),
				note: z.string().max(500).optional(),
			}),
		)
		.mutation(async ({ input, ctx }) =>
			adapterMutation(
				ctx,
				"POST",
				`/api/admin/payments/${encodeURIComponent(input.orderId)}/mark-paid`,
				{ note: input.note || "" },
				{
					action: "update",
					resourceType: "service",
					resourceId: input.orderId,
					resourceName: "kukerkey-payment-mark-paid",
					metadata: { note: input.note || "" },
				},
			),
		),

	freeQuotaUpdate: ownerProcedure
		.input(
			z.object({
				enabled: z.boolean(),
				dailyTokens: z.number().int().min(0),
				trialDays: z.number().int().min(0).max(365),
			}),
		)
		.mutation(async ({ input, ctx }) =>
			adapterMutation(
				ctx,
				"PUT",
				"/api/admin/free-quota",
				{
					enabled: input.enabled,
					daily_tokens: input.dailyTokens,
					trial_days: input.trialDays,
				},
				{
					action: "update",
					resourceType: "settings",
					resourceName: "kukerkey-free-quota",
					metadata: { ...input },
				},
			),
		),

	settingsUpdate: ownerProcedure
		.input(
			z.object({
				defaultMarkupPercent: z.number().min(0).max(1000).optional(),
			}),
		)
		.mutation(async ({ input, ctx }) =>
			adapterMutation(
				ctx,
				"PUT",
				"/api/admin/settings",
				{ default_markup_percent: input.defaultMarkupPercent },
				{
					action: "update",
					resourceType: "settings",
					resourceName: "kukerkey-settings",
					metadata: { defaultMarkupPercent: input.defaultMarkupPercent },
				},
			),
		),

	virtualKeyRevoke: ownerProcedure
		.input(z.object({ id: z.string().min(1) }))
		.mutation(async ({ input, ctx }) =>
			adapterMutation(
				ctx,
				"POST",
				`/api/admin/virtual-keys/${encodeURIComponent(input.id)}/revoke`,
				{},
				{
					action: "delete",
					resourceType: "ai",
					resourceId: input.id,
					resourceName: "kukerkey-virtual-key",
				},
			),
		),

	playgroundChat: ownerProcedure
		.input(
			z.object({
				model: z.string().min(1),
				messages: z
					.array(
						z.object({
							role: z.enum(["system", "user", "assistant"]),
							content: z.string().max(20000),
						}),
					)
					.min(1),
				temperature: z.number().min(0).max(2).optional(),
				maxTokens: z.number().int().min(1).max(8192).optional(),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			const result = await adapterMutation<{
				model: string;
				content: string;
				usage: {
					prompt_tokens: number;
					completion_tokens: number;
					total_tokens: number;
				};
				cost_idr: number;
				sell_idr: number;
				latency_ms: number;
				note: string;
			}>(
				ctx,
				"POST",
				"/api/admin/playground/chat",
				{
					model: input.model,
					messages: input.messages,
					temperature: input.temperature,
					max_tokens: input.maxTokens,
				},
				{
					action: "run",
					resourceType: "ai",
					resourceId: input.model,
					resourceName: "kukerkey-playground",
				},
			);
			return {
				model: result.model,
				content: result.content,
				promptTokens: result.usage?.prompt_tokens ?? 0,
				completionTokens: result.usage?.completion_tokens ?? 0,
				totalTokens: result.usage?.total_tokens ?? 0,
				costIdr: result.cost_idr,
				sellIdr: result.sell_idr,
				latencyMs: result.latency_ms,
				note: result.note,
			};
		}),

	// ---------- Konfigurasi ----------

	adapterConfigSave: ownerProcedure
		.input(
			z.object({
				adapterUrl: z.string().trim().max(500).optional(),
				adapterToken: z.string().trim().max(500).optional(),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			const org = ctx.session.activeOrganizationId;
			if (input.adapterUrl) {
				let parsed: URL;
				try {
					parsed = new URL(input.adapterUrl);
				} catch {
					throw new TRPCError({
						code: "BAD_REQUEST",
						message: "URL adapter tidak valid",
					});
				}
				if (!["http:", "https:"].includes(parsed.protocol)) {
					throw new TRPCError({
						code: "BAD_REQUEST",
						message: "URL adapter harus http atau https",
					});
				}
			}
			const [existing] = await db
				.select()
				.from(kukerkeyAdminConfig)
				.where(eq(kukerkeyAdminConfig.organizationId, org))
				.limit(1);
			const values = {
				adapterUrl: input.adapterUrl
					? input.adapterUrl.replace(/\/+$/, "")
					: (existing?.adapterUrl ?? null),
				adapterToken: input.adapterToken
					? input.adapterToken
					: (existing?.adapterToken ?? null),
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
			await audit(ctx, {
				action: "update",
				resourceType: "settings",
				resourceName: "kukerkey-adapter-config",
			});
			const adapter = await getKukerKeyAdapterConfig(org);
			return {
				configured: adapter.configured,
				baseUrlHost: adapter.baseUrlHost,
				source: adapter.source,
				tokenMasked: adapter.tokenMasked,
			};
		}),

	adapterConfigDelete: ownerProcedure.mutation(async ({ ctx }) => {
		const org = ctx.session.activeOrganizationId;
		await db
			.update(kukerkeyAdminConfig)
			.set({
				adapterUrl: null,
				adapterToken: null,
				updatedAt: new Date().toISOString(),
			})
			.where(eq(kukerkeyAdminConfig.organizationId, org));
		await audit(ctx, {
			action: "delete",
			resourceType: "settings",
			resourceName: "kukerkey-adapter-config",
		});
		return { deleted: true as const };
	}),
});
