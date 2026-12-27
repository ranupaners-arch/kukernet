import type { IncomingMessage, ServerResponse } from "node:http";
import { validateRequest } from "@kukernet/server/lib/auth";
import { sendJson } from "../http";
import { resolveKukerKeyAdapterConfig } from "../utils/kukerkey-admin";

// Proxy streaming playground KukerKey: sesi owner KukerNet diteruskan ke
// adapter (token admin tidak pernah ke browser), SSE delta diteruskan
// apa adanya supaya jawaban tampil bertahap.
export default async function handler(
	req: IncomingMessage,
	res: ServerResponse,
) {
	if (req.method !== "POST") {
		return sendJson(res, 405, { error: { message: "Method tidak didukung" } });
	}
	const { session, user } = await validateRequest(req);
	if (!session || !user || user.role !== "owner") {
		return sendJson(res, 401, {
			error: { message: "Hanya owner yang bisa memakai playground" },
		});
	}
	const chunks: Buffer[] = [];
	let size = 0;
	for await (const chunk of req) {
		size += (chunk as Buffer).length;
		if (size > 256_000) {
			return sendJson(res, 413, { error: { message: "Pesan terlalu besar" } });
		}
		chunks.push(chunk as Buffer);
	}
	let body: unknown;
	try {
		body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
	} catch {
		return sendJson(res, 400, { error: { message: "Body JSON tidak valid" } });
	}
	const adapter = await resolveKukerKeyAdapterConfig(
		session.activeOrganizationId || undefined,
	);
	if (!adapter.configured) {
		return sendJson(res, 503, {
			error: { message: "Adapter KukerKey belum dikonfigurasi" },
		});
	}
	const abort = new AbortController();
	res.on("close", () => abort.abort());
	let upstream: Response;
	try {
		upstream = await fetch(
			`${adapter.baseUrl}/api/admin/playground/chat/stream`,
			{
				method: "POST",
				headers: {
					Authorization: `Bearer ${adapter.token}`,
					"content-type": "application/json",
					"x-admin-actor": user.email,
				},
				body: JSON.stringify(body),
				signal: abort.signal,
			},
		);
	} catch {
		return sendJson(res, 502, {
			error: { message: "Adapter KukerKey tidak bisa dihubungi" },
		});
	}
	if (!upstream.ok || !upstream.body) {
		const data = (await upstream.json().catch(() => ({}))) as {
			error?: { message?: string };
		};
		return sendJson(res, upstream.status, {
			error: {
				message:
					data.error?.message || `Adapter menjawab HTTP ${upstream.status}`,
			},
		});
	}
	res.writeHead(200, {
		"content-type": "text/event-stream; charset=utf-8",
		"cache-control": "no-store",
		"x-accel-buffering": "no",
	});
	const reader = upstream.body.getReader();
	try {
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			if (!res.writableEnded) res.write(Buffer.from(value));
		}
	} catch {
		// Klien membatalkan / upstream putus: tutup saja.
	} finally {
		if (!res.writableEnded) res.end();
	}
}
