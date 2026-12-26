// Pertahanan endpoint publik KukerHub: rate limit in-memory, log
// penyalahgunaan, dan honeypot terisolasi. Polanya terinspirasi gateway
// defense/deception (rate limit + umpan + observability serangan), kodenya
// ditulis sendiri untuk KukerHub. Honeypot tidak menyentuh data apa pun dan
// menjawab persis seperti route yang tidak ada.
import type { IncomingMessage } from "node:http";
import { db } from "@/server/db";
import { kukerhubAbuseLogs } from "@/server/db/schema";
import { rateLimitAllow } from "./kukerhub-rate-limit";

export { rateLimitAllow };

export type AbuseKind =
	| "webhook_invalid_signature"
	| "webhook_rate_limited"
	| "webhook_bad_request"
	| "honeypot"
	| "domain_check_rate_limited";

export function clientIp(req: IncomingMessage): string {
	const cf = req.headers["cf-connecting-ip"];
	if (typeof cf === "string" && cf) return cf;
	const forwarded = req.headers["x-forwarded-for"];
	if (typeof forwarded === "string" && forwarded) {
		return forwarded.split(",")[0]?.trim() || "unknown";
	}
	return req.socket.remoteAddress ?? "unknown";
}

/**
 * Catat serangan, best-effort: kegagalan log tidak boleh mengubah jawaban
 * endpoint. Penulisan log sendiri dibatasi per IP+kind supaya banjir
 * serangan tidak membanjiri database.
 */
export async function logAbuse(input: {
	kind: AbuseKind;
	ip?: string | null;
	path?: string | null;
	method?: string | null;
	userAgent?: string | null;
	detail?: string | null;
}): Promise<void> {
	const throttleKey = `abuselog:${input.kind}:${input.ip ?? "unknown"}`;
	if (!rateLimitAllow(throttleKey, 10, 60_000)) return;
	try {
		await db.insert(kukerhubAbuseLogs).values({
			kind: input.kind,
			ip: input.ip ?? null,
			path: input.path?.slice(0, 300) ?? null,
			method: input.method ?? null,
			userAgent: input.userAgent?.slice(0, 300) ?? null,
			detail: input.detail?.slice(0, 300) ?? null,
		});
	} catch {
		// Observability tidak boleh menjatuhkan endpoint publik.
	}
}

export function logAbuseFromRequest(
	req: IncomingMessage,
	kind: AbuseKind,
	detail?: string,
): Promise<void> {
	return logAbuse({
		kind,
		ip: clientIp(req),
		path: req.url ?? null,
		method: req.method ?? null,
		userAgent:
			typeof req.headers["user-agent"] === "string"
				? req.headers["user-agent"]
				: null,
		detail: detail ?? null,
	});
}
