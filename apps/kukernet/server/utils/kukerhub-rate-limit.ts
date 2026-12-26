// Rate limit sliding-window in-memory per kunci (IP/akun). Murni tanpa DB
// supaya bisa dibuktikan lokal. Cukup untuk satu proses KukerNet; bila nanti
// multi-instance, pindahkan hitungannya ke Redis/database.
const windows = new Map<string, number[]>();

/** true bila permintaan masih di bawah batas dalam jendela berjalan. */
export function rateLimitAllow(
	key: string,
	limit: number,
	windowMs: number,
	now = Date.now(),
): boolean {
	const hits = (windows.get(key) ?? []).filter((t) => now - t < windowMs);
	if (hits.length >= limit) {
		windows.set(key, hits);
		return false;
	}
	hits.push(now);
	windows.set(key, hits);
	if (windows.size > 10_000) {
		for (const [k, v] of windows) {
			if (v.every((t) => now - t >= windowMs)) windows.delete(k);
		}
	}
	return true;
}
