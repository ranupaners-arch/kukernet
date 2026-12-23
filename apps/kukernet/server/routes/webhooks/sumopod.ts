import type { IncomingMessage, ServerResponse } from "node:http";
import { db } from "@kukernet/server/db";
import { eq } from "drizzle-orm";
import { kukerhubInvoices, kukerhubPaymentEvents } from "@/server/db/schema";
import { sendJson } from "../../http";
import { verifySumopodWebhook } from "../../utils/sumopod-payment";
import { sendExpoPushSafe } from "@kukernet/server/utils/notifications/expo-push";

// Webhook Sumopod Managed Payment. Tanpa login; tanda tangan Svix/token
// wajib valid sebelum apa pun diubah. Idempotent per event.
const KNOWN_EVENTS = new Set([
	"payment.completed",
	"payment.failed",
	"payment.expired",
	"payment.test",
]);
const MAX_BODY_SIZE = 1024 * 1024;

export default async function handler(
	req: IncomingMessage,
	res: ServerResponse,
) {
	if (req.method !== "POST") {
		res.setHeader("Allow", ["POST"]);
		sendJson(res, 405, { ok: false, error: "method_not_allowed" });
		return;
	}
	const chunks: Buffer[] = [];
	let size = 0;
	for await (const chunk of req) {
		size += chunk.length;
		if (size <= MAX_BODY_SIZE) chunks.push(chunk as Buffer);
	}
	if (size > MAX_BODY_SIZE) {
		sendJson(res, 413, { ok: false, error: "body_too_large" });
		return;
	}
	const rawBody = Buffer.concat(chunks).toString("utf8");
	if (!(await verifySumopodWebhook(rawBody, req.headers))) {
		sendJson(res, 401, { ok: false, error: "invalid_signature" });
		return;
	}
	let event: {
		event_type?: unknown;
		data?: Record<string, unknown>;
	};
	try {
		event = JSON.parse(rawBody);
	} catch {
		sendJson(res, 400, { ok: false, error: "invalid_json" });
		return;
	}
	const eventType =
		typeof event.event_type === "string" ? event.event_type : "";
	if (!KNOWN_EVENTS.has(eventType)) {
		sendJson(res, 400, { ok: false, error: "unknown_event" });
		return;
	}
	const data = event.data ?? {};
	const str = (value: unknown) =>
		typeof value === "string" && value ? value : null;
	const orderId = str(data.order_id);
	const paymentId = str(data.payment_id);
	const svixId = req.headers["svix-id"];
	const eventKey =
		(typeof svixId === "string" && svixId) ||
		`${eventType}:${paymentId ?? orderId ?? "unknown"}`;

	if (eventType === "payment.test") {
		const inserted = await db
			.insert(kukerhubPaymentEvents)
			.values({ eventKey, eventType, orderId, paymentId })
			.onConflictDoNothing()
			.returning({ id: kukerhubPaymentEvents.id });
		sendJson(res, 200, {
			ok: true,
			duplicate: inserted.length === 0,
			status: "test",
		});
		return;
	}

	if (!orderId) {
		sendJson(res, 400, { ok: false, error: "missing_order_id" });
		return;
	}
	const [invoice] = await db
		.select()
		.from(kukerhubInvoices)
		.where(eq(kukerhubInvoices.paymentOrderId, orderId));
	if (!invoice) {
		sendJson(res, 404, { ok: false, error: "unknown_order" });
		return;
	}
	if (Number(data.amount) !== invoice.amountRupiah) {
		sendJson(res, 400, { ok: false, error: "amount_mismatch" });
		return;
	}

	const result = await db.transaction(async (tx) => {
		const inserted = await tx
			.insert(kukerhubPaymentEvents)
			.values({
				organizationId: invoice.organizationId,
				eventKey,
				eventType,
				orderId,
				paymentId,
			})
			.onConflictDoNothing()
			.returning({ id: kukerhubPaymentEvents.id });
		if (inserted.length === 0) return { duplicate: true as const };
		if (eventType === "payment.completed") {
			await tx
				.update(kukerhubInvoices)
				.set({
					status: "paid",
					paidAt: str(data.paid_at) ?? new Date().toISOString(),
					paymentStatus: "completed",
					...(paymentId ? { paymentId } : {}),
				})
				.where(eq(kukerhubInvoices.id, invoice.id));
		} else if (invoice.status !== "paid") {
			await tx
				.update(kukerhubInvoices)
				.set({
					paymentStatus: eventType === "payment.failed" ? "failed" : "expired",
					...(paymentId ? { paymentId } : {}),
				})
				.where(eq(kukerhubInvoices.id, invoice.id));
		}
		return { duplicate: false as const };
	});
	if (!result.duplicate && eventType === "payment.completed") {
		await sendExpoPushSafe(invoice.organizationId, {
			title: "Tagihan KukerHub lunas",
			body: `Pembayaran Rp${invoice.amountRupiah.toLocaleString("id-ID")} diterima.`,
			data: { type: "kukerhub-paid", invoiceId: invoice.id },
		});
	}
	sendJson(res, 200, {
		ok: true,
		duplicate: result.duplicate,
		status: eventType.replace("payment.", ""),
	});
}
