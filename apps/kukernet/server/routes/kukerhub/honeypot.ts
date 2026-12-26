import type { IncomingMessage, ServerResponse } from "node:http";
import { sendJson } from "../../http";
import { logAbuseFromRequest } from "../../utils/kukerhub-abuse";

// Honeypot terisolasi KukerHub: path umpan yang biasa dipindai penyerang
// (file env, login admin palsu, config). Tidak membaca data, tidak mengubah
// apa pun, jawabannya persis 404 route yang tidak ada. Yang dicatat hanya
// metadata pemindai untuk observability di section Pengaturan KukerHub.
export default async function handler(
	req: IncomingMessage,
	res: ServerResponse,
) {
	// Buang body tanpa menyimpannya supaya koneksi tidak menggantung.
	req.resume();
	await logAbuseFromRequest(req, "honeypot", "path umpan diakses");
	sendJson(res, 404, { error: "Not Found" });
}
