import { db } from "@kukernet/server/db";
import { kukerkeyAdminConfig } from "@kukernet/server/db/schema";
import { eq } from "drizzle-orm";
import { maskSecret } from "./sumopod-payment";

// Konfigurasi KukerKey. Sumber utama dashboard adalah adapter router sendiri
// (URL + token admin adapter, token terenkripsi at-rest, fallback env
// KUKERKEY_ADAPTER_URL / KUKERKEY_ADAPTER_TOKEN). Admin API SumoRouter hanya
// fallback baca-saja berlabel legacy selama masa pindah dan sumber katalog
// modal saat sinkron harga; tidak ada tulis dashboard/saldo ke SumoRouter.
// Kunci tidak pernah dilog atau dikembalikan ke client, hanya status masking.

export type KukerKeyAdminConfig = {
	configured: boolean;
	baseUrl: string;
	baseUrlHost: string;
	source: "database" | "env" | "none";
	adminApiKeyMasked: string | null;
};

export type KukerKeyAdapterConfig = {
	configured: boolean;
	baseUrl: string;
	baseUrlHost: string;
	source: "database" | "env" | "none";
	tokenMasked: string | null;
};

type ResolvedLegacy = KukerKeyAdminConfig & { adminApiKey: string };
type ResolvedAdapter = KukerKeyAdapterConfig & { token: string };

const env = (name: string) => process.env[name]?.trim() || "";

const hostOf = (baseUrl: string) => {
	try {
		return new URL(baseUrl).host;
	} catch {
		return baseUrl;
	}
};

// Host adapter sendiri tidak pernah boleh jadi target legacy: fallback
// legacy yang menembak adapter dengan kunci SumoRouter hanya menghasilkan
// auth gagal + skor abuse. Legacy hanya aktif bila URL upstream asli
// diisi eksplisit lewat KUKERKEY_ADMIN_API_URL.
const ADAPTER_HOSTS = new Set([
	"api.kukerjain.dev",
	"hub.kukerjain.dev",
	"kukerkey-adapter",
	"kukerkey-api-adapter",
]);

const buildLegacy = (input: {
	adminApiKey: string;
	source: ResolvedLegacy["source"];
}): ResolvedLegacy => {
	const explicitUrl = env("KUKERKEY_ADMIN_API_URL");
	const baseUrl = explicitUrl.replace(/\/+$/, "");
	const host = baseUrl ? hostOf(baseUrl).split(":")[0] : "";
	const pointsAtAdapter = !host || ADAPTER_HOSTS.has(host);
	return {
		configured: Boolean(input.adminApiKey && explicitUrl && !pointsAtAdapter),
		baseUrl,
		baseUrlHost: hostOf(baseUrl),
		source: input.source,
		adminApiKeyMasked: maskSecret(input.adminApiKey),
		adminApiKey: input.adminApiKey,
	};
};

const buildAdapter = (input: {
	baseUrl: string;
	token: string;
	source: ResolvedAdapter["source"];
}): ResolvedAdapter => {
	const baseUrl = input.baseUrl.replace(/\/+$/, "");
	return {
		configured: Boolean(baseUrl && input.token),
		baseUrl,
		baseUrlHost: baseUrl ? hostOf(baseUrl) : "",
		source: input.source,
		tokenMasked: maskSecret(input.token),
		token: input.token,
	};
};

async function configRow(organizationId?: string) {
	try {
		const rows = organizationId
			? await db
					.select()
					.from(kukerkeyAdminConfig)
					.where(eq(kukerkeyAdminConfig.organizationId, organizationId))
					.limit(1)
			: await db.select().from(kukerkeyAdminConfig).limit(1);
		return rows[0] ?? null;
	} catch {
		// Tabel/kolom belum termigrasi dsb: fallback env, jangan jatuhkan halaman.
		return null;
	}
}

export const resolveKukerKeyAdminConfig = async (
	organizationId?: string,
): Promise<ResolvedLegacy> => {
	const row = await configRow(organizationId);
	if (row?.adminApiKey) {
		return buildLegacy({ adminApiKey: row.adminApiKey, source: "database" });
	}
	const adminApiKey = env("KUKERKEY_ADMIN_API_KEY");
	return buildLegacy({ adminApiKey, source: adminApiKey ? "env" : "none" });
};

export const getKukerKeyAdminConfig = async (
	organizationId?: string,
): Promise<KukerKeyAdminConfig> => {
	const { adminApiKey: _key, ...pub } =
		await resolveKukerKeyAdminConfig(organizationId);
	return pub;
};

export const resolveKukerKeyAdapterConfig = async (
	organizationId?: string,
): Promise<ResolvedAdapter> => {
	const row = await configRow(organizationId);
	if (row?.adapterUrl && row?.adapterToken) {
		return buildAdapter({
			baseUrl: row.adapterUrl,
			token: row.adapterToken,
			source: "database",
		});
	}
	const baseUrl = env("KUKERKEY_ADAPTER_URL");
	const token = env("KUKERKEY_ADAPTER_TOKEN");
	if (baseUrl && token) {
		return buildAdapter({ baseUrl, token, source: "env" });
	}
	// URL dari form tanpa token (atau sebaliknya) tetap ditampilkan host-nya
	// supaya owner tahu bagian mana yang kurang, tapi belum configured.
	return buildAdapter({
		baseUrl: row?.adapterUrl || baseUrl,
		token: row?.adapterToken || token,
		source: row?.adapterUrl || row?.adapterToken ? "database" : "none",
	});
};

export const getKukerKeyAdapterConfig = async (
	organizationId?: string,
): Promise<KukerKeyAdapterConfig> => {
	const { token: _token, ...pub } =
		await resolveKukerKeyAdapterConfig(organizationId);
	return pub;
};

export class KukerKeyAdapterError extends Error {
	status: number;
	constructor(status: number, message: string) {
		super(message);
		this.status = status;
	}
}

// Panggilan server-side ke admin API adapter. Token tidak pernah ke browser.
export async function adapterRequest<T>(
	organizationId: string,
	actorEmail: string,
	method: string,
	path: string,
	body?: unknown,
): Promise<T> {
	const adapter = await resolveKukerKeyAdapterConfig(organizationId);
	if (!adapter.configured) {
		throw new KukerKeyAdapterError(
			503,
			"Adapter KukerKey belum dikonfigurasi. Isi URL dan token admin adapter di Pengaturan KukerKey.",
		);
	}
	let response: Response;
	try {
		response = await fetch(`${adapter.baseUrl}${path}`, {
			method,
			headers: {
				Authorization: `Bearer ${adapter.token}`,
				"content-type": "application/json",
				"x-admin-actor": actorEmail,
			},
			body: body == null ? undefined : JSON.stringify(body),
			signal: AbortSignal.timeout(method === "GET" ? 15_000 : 130_000),
		});
	} catch {
		throw new KukerKeyAdapterError(
			502,
			`Adapter KukerKey tidak bisa dihubungi di ${adapter.baseUrlHost}`,
		);
	}
	const data = (await response.json().catch(() => ({}))) as {
		error?: { message?: string };
	};
	if (!response.ok) {
		throw new KukerKeyAdapterError(
			response.status,
			data.error?.message ||
				`Adapter KukerKey menjawab HTTP ${response.status} untuk ${path}`,
		);
	}
	return data as T;
}
