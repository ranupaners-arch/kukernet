import { createHmac, timingSafeEqual } from "node:crypto";

// Client Sumopod Managed Payment (QRIS), mengikuti kontrak foundation
// kukernet-business-foundation/apps/api/sumopod.mjs. Secret hanya dibaca
// dari env dan tidak pernah dilog atau dikembalikan ke client.

export type SumopodPaymentConfig = {
	environment: "sandbox" | "live";
	configured: boolean;
	baseUrl: string;
	baseUrlHost: string;
	webhookSecretConfigured: boolean;
	webhookTokenConfigured: boolean;
};

const env = (name: string) => process.env[name]?.trim() || "";

export const getSumopodPaymentConfig = (): SumopodPaymentConfig => {
	const environment =
		env("SUMOPOD_PAYMENT_ENV") === "live" ? "live" : "sandbox";
	const baseUrl = (
		env("SUMOPOD_PAYMENT_BASE_URL") ||
		(environment === "live"
			? "https://api-pay.sumopod.com"
			: "https://api-pay-sandbox.sumopod.com")
	).replace(/\/+$/, "");
	let baseUrlHost = baseUrl;
	try {
		baseUrlHost = new URL(baseUrl).host;
	} catch {
		// Host apa adanya bila URL tidak valid; createPayment akan gagal jujur.
	}
	return {
		environment,
		configured: Boolean(env("SUMOPOD_PAYMENT_API_KEY")),
		baseUrl,
		baseUrlHost,
		webhookSecretConfigured: Boolean(env("SUMOPOD_WEBHOOK_SIGNING_SECRET")),
		webhookTokenConfigured: Boolean(env("SUMOPOD_WEBHOOK_TOKEN")),
	};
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
}): Promise<CreatedPayment> => {
	const config = getSumopodPaymentConfig();
	const apiKey = env("SUMOPOD_PAYMENT_API_KEY");
	if (!apiKey) {
		throw new Error("SUMOPOD_PAYMENT_API_KEY belum diisi");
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
			headers: { "content-type": "application/json", "x-api-key": apiKey },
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
		// QR payload hanya bila respons Sumopod memang memuatnya.
		qrPayload: str(data.qr_string) ?? str(data.qr_payload) ?? str(data.qr_code),
		expiresAt: str(data.expires_at),
	};
};

const safeEqual = (a: string, b: string) => {
	const x = Buffer.from(a);
	const y = Buffer.from(b);
	return x.length === y.length && timingSafeEqual(x, y);
};

export const verifySumopodWebhook = (
	rawBody: string,
	headers: Record<string, string | string[] | undefined>,
): boolean => {
	const header = (name: string) => {
		const value = headers[name];
		return Array.isArray(value) ? value[0] : value;
	};
	const webhookToken = env("SUMOPOD_WEBHOOK_TOKEN");
	const tokenHeader = header("x-webhook-token");
	if (webhookToken && tokenHeader) return safeEqual(tokenHeader, webhookToken);
	const signingSecret = env("SUMOPOD_WEBHOOK_SIGNING_SECRET");
	if (!signingSecret) return false;
	const secret = Buffer.from(signingSecret.replace(/^whsec_/, ""), "base64");
	const expected = createHmac("sha256", secret)
		.update(`${header("svix-id")}.${header("svix-timestamp")}.${rawBody}`)
		.digest("base64");
	return String(header("svix-signature") ?? "")
		.split(" ")
		.some((value) => safeEqual(value.replace(/^v1,/, ""), expected));
};
