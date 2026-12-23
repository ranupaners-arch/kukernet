import { createTRPCRouter, ownerProcedure } from "../trpc";

const sections = [
	"ringkasan",
	"user",
	"model-provider",
	"harga",
	"paket-kuota",
	"pembayaran",
	"usage-margin",
	"support",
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

function config() {
	return {
		baseUrl: (
			process.env.KUKERKEY_ADMIN_API_URL ||
			"https://api.kukerjain.dev/api/admin"
		).replace(/\/$/, ""),
		apiKey: process.env.KUKERKEY_ADMIN_API_KEY || "",
	};
}

async function fetchPart<T>(
	path: string,
	parse: (data: unknown) => T,
): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
	const { baseUrl, apiKey } = config();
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

export const kukerkeyRouter = createTRPCRouter({
	summary: ownerProcedure.query(() => ({
		module: "kukerkey" as const,
		status: "foundation" as const,
		sections,
		adapterConfigured: Boolean(process.env.KUKERKEY_ADAPTER_URL),
		axonhubConfigured: Boolean(process.env.AXONHUB_BASE_URL),
		sumopodQrisConfigured: Boolean(process.env.SUMOPOD_PAYMENT_API_KEY),
		adminApiConfigured: Boolean(config().apiKey),
	})),
	dashboard: ownerProcedure.query(async () => {
		const connections = {
			adapterConfigured: Boolean(process.env.KUKERKEY_ADAPTER_URL),
			axonhubConfigured: Boolean(process.env.AXONHUB_BASE_URL),
			sumopodQrisConfigured: Boolean(process.env.SUMOPOD_PAYMENT_API_KEY),
			adminApiConfigured: Boolean(config().apiKey),
		};
		if (!connections.adminApiConfigured) {
			return {
				configured: false as const,
				sections,
				connections,
				analytics: null,
				users: null,
				models: null,
				payments: null,
				errors: {} as Record<string, string>,
			};
		}
		const [analytics, users, models, payments] = await Promise.all([
			fetchPart("/analytics", parseAnalytics),
			fetchPart("/users?limit=100", parseUsers),
			fetchPart("/models", parseModels),
			fetchPart("/payments?limit=20", parsePayments),
		]);
		const errors: Record<string, string> = {};
		if (!analytics.ok) errors.analytics = analytics.error;
		if (!users.ok) errors.users = users.error;
		if (!models.ok) errors.models = models.error;
		if (!payments.ok) errors.payments = payments.error;
		return {
			configured: true as const,
			sections,
			connections,
			analytics: analytics.ok ? analytics.data : null,
			users: users.ok ? users.data : null,
			models: models.ok ? models.data : null,
			payments: payments.ok ? payments.data : null,
			errors,
		};
	}),
});
