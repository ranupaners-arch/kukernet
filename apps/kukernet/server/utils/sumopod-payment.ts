import { createHmac, timingSafeEqual } from "node:crypto";
import { db } from "@kukernet/server/db";
import { kukerhubPaymentConfig } from "@kukernet/server/db/schema";
import { eq } from "drizzle-orm";

// Client Sumopod Managed Payment (QRIS). Konfigurasi dibaca dari database
// KukerHub dulu (form Pengaturan owner, terenkripsi at-rest), fallback env.
// Secret tidak pernah dilog atau dikembalikan ke client.

export type SumopodPaymentConfig = {
	environment: "sandbox" | "live";
	configured: boolean;
	baseUrl: string;
	baseUrlHost: string;
	webhookSecretConfigured: boolean;
	webhookTokenConfigured: boolean;
	source: "database" | "env" | "none";
	apiKeyMasked: string | null;
	webhookSecretMasked: string | null;
};

type Resolved = SumopodPaymentConfig & {
	apiKey: string;
	webhookSigningSecret: string;
};

const env = (name: string) => process.env[name]?.trim() || "";
export const maskSecret = (value: string | null | undefined) =>
	value ? `••••${value.slice(-4)}` : null;

const build = (input: {
	environment: "sandbox" | "live";
	apiKey: string;
	webhookSigningSecret: string;
	source: Resolved["source"];
}): Resolved => {
	const baseUrl = (
		env("SUMOPOD_PAYMENT_BASE_URL") ||
		(input.environment === "live"
			? "https://api-pay.sumopod.com"
			: "https://api-pay-sandbox.sumopod.com")
	).replace(/\/+$/, "");
	let baseUrlHost = baseUrl;
	try {
		baseUrlHost = new URL(baseUrl).host;
	} catch {}
	return {
		environment: input.environment,
		configured: Boolean(input.apiKey),
		baseUrl,
		baseUrlHost,
		webhookSecretConfigured: Boolean(input.webhookSigningSecret),
		webhookTokenConfigured: Boolean(env("SUMOPOD_WEBHOOK_TOKEN")),
		source: input.source,
		apiKeyMasked: maskSecret(input.apiKey),
		webhookSecretMasked: maskSecret(input.webhookSigningSecret),
		apiKey: input.apiKey,
		webhookSigningSecret: input.webhookSigningSecret,
	};
};

const envConfig = (): Resolved =>
	build({
		environment: env("SUMOPOD_PAYMENT_ENV") === "live" ? "live" : "sandbox",
		apiKey: env("SUMOPOD_PAYMENT_API_KEY"),
		webhookSigningSecret: env("SUMOPOD_WEBHOOK_SIGNING_SECRET"),
		source: env("SUMOPOD_PAYMENT_API_KEY") ? "env" : "none",
	});

// organizationId kosong = webhook: pakai konfigurasi database pertama yang
// terisi (satu owner deployment), fallback env.
export const resolveSumopodPaymentConfig = async (
	organizationId?: string,
): Promise<Resolved> => {
	try {
		const rows = organizationId
			? await db
					.select()
					.from(kukerhubPaymentConfig)
					.where(eq(kukerhubPaymentConfig.organizationId, organizationId))
					.limit(1)
			: await db.select().from(kukerhubPaymentConfig).limit(1);
		const row = rows[0];
		if (row && (row.apiKey || row.webhookSigningSecret)) {
			return build({
				environment: row.environment === "live" ? "live" : "sandbox",
				apiKey: row.apiKey ?? "",
				webhookSigningSecret: row.webhookSigningSecret ?? "",
				source: "database",
			});
		}
	} catch {
		// Tabel belum termigrasi dsb: fallback env, jangan jatuhkan halaman.
	}
	return envConfig();
};

export const getSumopodPaymentConfig = async (
	organizationId?: string,
): Promise<SumopodPaymentConfig> => {
	const {
		apiKey: _a,
		webhookSigningSecret: _w,
		...pub
	} = await resolveSumopodPaymentConfig(organizationId);
	return pub;
};

export type CreatedPayment = {
	paymentId: string | null;
	status: string;
	paymentLinkUrl: string | null;
	qrPayload: string | null;
	expiresAt: string | null;
};

export const createSumopodPayment = async (input: {
	orderId: string;
	amountRupiah: number;
	organizationId?: string;
}): Promise<CreatedPayment> => {
	const config = await resolveSumopodPaymentConfig(input.organizationId);
	if (!config.apiKey) {
		throw new Error("Kunci QRIS Sumopod belum diisi di Pengaturan KukerHub");
	}
	const payload: Record<string, unknown> = {
		order_id: input.orderId,
		amount: input.amountRupiah,
		currency: "IDR",
		expires_in_hours: 24,
		payment_method_type_code: "QRIS",
	};
	const successReturnUrl = env("SUMOPOD_SUCCESS_RETURN_URL");
	const cancelReturnUrl = env("SUMOPOD_CANCEL_RETURN_URL");
	if (successReturnUrl) payload.success_return_url = successReturnUrl;
	if (cancelReturnUrl) payload.cancel_return_url = cancelReturnUrl;

	let response: Response;
	try {
		response = await fetch(`${config.baseUrl}/api/v1/payments`, {
			method: "POST",
			headers: {
				"content-type": "application/json",
				"x-api-key": config.apiKey,
			},
			body: JSON.stringify(payload),
		});
	} catch {
		throw new Error(
			`Sumopod ${config.environment} tidak bisa dihubungi (${config.baseUrlHost})`,
		);
	}
	const data = (await response.json().catch(() => ({}))) as Record<
		string,
		unknown
	>;
	if (!response.ok) {
		const message =
			typeof data.message === "string"
				? data.message
				: typeof data.error === "string"
					? data.error
					: `Sumopod menolak pembuatan pembayaran (HTTP ${response.status})`;
		throw new Error(message);
	}
	const str = (value: unknown) =>
		typeof value === "string" && value ? value : null;
	return {
		paymentId: str(data.payment_id),
		status: str(data.status) ?? "pending",
		paymentLinkUrl: str(data.payment_link_url),
		qrPayload: str(data.qr_string) ?? str(data.qr_payload) ?? str(data.qr_code),
		expiresAt: str(data.expires_at),
	};
};

const safeEqual = (a: string, b: string) => {
	const x = Buffer.from(a);
	const y = Buffer.from(b);
	return x.length === y.length && timingSafeEqual(x, y);
};

export const verifySumopodWebhook = async (
	rawBody: string,
	headers: Record<string, string | string[] | undefined>,
): Promise<boolean> => {
	const header = (name: string) => {
		const value = headers[name];
		return Array.isArray(value) ? value[0] : value;
	};
	const webhookToken = env("SUMOPOD_WEBHOOK_TOKEN");
	const tokenHeader = header("x-webhook-token");
	if (webhookToken && tokenHeader) return safeEqual(tokenHeader, webhookToken);
	const config = await resolveSumopodPaymentConfig();
	const signingSecret = config.webhookSigningSecret;
	if (!signingSecret) return false;
	const secret = Buffer.from(signingSecret.replace(/^whsec_/, ""), "base64");
	const expected = createHmac("sha256", secret)
		.update(`${header("svix-id")}.${header("svix-timestamp")}.${rawBody}`)
		.digest("base64");
	return String(header("svix-signature") ?? "")
		.split(" ")
		.some((value) => safeEqual(value.replace(/^v1,/, ""), expected));
};
