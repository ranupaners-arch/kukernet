import { db } from "@kukernet/server/db";
import { kukerkeyAdminConfig } from "@kukernet/server/db/schema";
import { eq } from "drizzle-orm";
import { maskSecret } from "./sumopod-payment";

// Konfigurasi Admin API KukerKey. Kunci dibaca dari database dulu (form
// Pengaturan owner, terenkripsi at-rest), fallback env KUKERKEY_ADMIN_API_KEY.
// URL Admin API tetap dari env/default. Kunci tidak pernah dilog atau
// dikembalikan ke client, hanya status termasking.

export type KukerKeyAdminConfig = {
	configured: boolean;
	baseUrl: string;
	baseUrlHost: string;
	source: "database" | "env" | "none";
	adminApiKeyMasked: string | null;
};

type Resolved = KukerKeyAdminConfig & { adminApiKey: string };

const env = (name: string) => process.env[name]?.trim() || "";

const build = (input: {
	adminApiKey: string;
	source: Resolved["source"];
}): Resolved => {
	const baseUrl = (
		env("KUKERKEY_ADMIN_API_URL") || "https://api.kukerjain.dev/api/admin"
	).replace(/\/+$/, "");
	let baseUrlHost = baseUrl;
	try {
		baseUrlHost = new URL(baseUrl).host;
	} catch {}
	return {
		configured: Boolean(input.adminApiKey),
		baseUrl,
		baseUrlHost,
		source: input.source,
		adminApiKeyMasked: maskSecret(input.adminApiKey),
		adminApiKey: input.adminApiKey,
	};
};

export const resolveKukerKeyAdminConfig = async (
	organizationId?: string,
): Promise<Resolved> => {
	try {
		const rows = organizationId
			? await db
					.select()
					.from(kukerkeyAdminConfig)
					.where(eq(kukerkeyAdminConfig.organizationId, organizationId))
					.limit(1)
			: await db.select().from(kukerkeyAdminConfig).limit(1);
		const row = rows[0];
		if (row?.adminApiKey) {
			return build({ adminApiKey: row.adminApiKey, source: "database" });
		}
	} catch {
		// Tabel belum termigrasi dsb: fallback env, jangan jatuhkan halaman.
	}
	const adminApiKey = env("KUKERKEY_ADMIN_API_KEY");
	return build({ adminApiKey, source: adminApiKey ? "env" : "none" });
};

export const getKukerKeyAdminConfig = async (
	organizationId?: string,
): Promise<KukerKeyAdminConfig> => {
	const { adminApiKey: _key, ...pub } =
		await resolveKukerKeyAdminConfig(organizationId);
	return pub;
};
