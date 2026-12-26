// Cek ketersediaan domain lewat RDAP registry asli, tanpa akun registrar.
// Diport dari bukti foundation modules/kukerhub/connections.mjs (26 Des 2026):
// kukerjain.dev terdaftar di CloudFlare, Inc.; domain .com yang belum ada
// terbaca kemungkinan tersedia. Pembelian/transfer domain TIDAK tersambung:
// butuh akun registrar dan saldo, jadi hasil cek tidak pernah mengklaim bisa dibeli di sini.

const RDAP_BY_TLD: Record<string, string> = {
	com: "https://rdap.verisign.com/com/v1/domain/",
	net: "https://rdap.verisign.com/net/v1/domain/",
	dev: "https://pubapi.registry.google/rdap/domain/",
	app: "https://pubapi.registry.google/rdap/domain/",
};

export interface DomainCheckResult {
	domain: string;
	available: boolean;
	source: "rdap";
	registrar: string | null;
	status: string[];
	expiresAt: string | null;
	checkedAt: string;
	note: string;
	purchaseConnected: false;
}

export function normalizeDomain(input: string): string {
	const name = String(input || "")
		.trim()
		.toLowerCase()
		.replace(/^https?:\/\//, "")
		.replace(/\/.*$/, "")
		.replace(/\.$/, "");
	if (
		!/^(?=.{4,253}$)[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(
			name,
		)
	) {
		throw new Error(`Domain tidak valid: ${input}`);
	}
	return name;
}

interface RdapEntity {
	roles?: string[];
	vcardArray?: [string, Array<[string, unknown, string, string]>];
}
interface RdapResponse {
	status?: string[];
	entities?: RdapEntity[];
	events?: Array<{ eventAction?: string; eventDate?: string }>;
}

export async function checkDomainAvailability(
	domain: string,
	{
		fetchImpl = fetch,
		rdapBase,
		timeoutMs = 10_000,
	}: {
		fetchImpl?: typeof fetch;
		rdapBase?: string;
		timeoutMs?: number;
	} = {},
): Promise<DomainCheckResult> {
	const name = normalizeDomain(domain);
	const tld = name.split(".").at(-1) ?? "";
	const base = rdapBase || RDAP_BY_TLD[tld] || "https://rdap.org/domain/";
	const checkedAt = new Date().toISOString();
	let response: Response | null = null;
	// Registry RDAP kadang menutup koneksi sekali (teramati di Verisign),
	// jadi kegagalan jaringan dicoba sekali lagi sebelum menyerah.
	let lastError: unknown = null;
	for (let attempt = 0; attempt < 3; attempt++) {
		try {
			response = await fetchImpl(base + encodeURIComponent(name), {
				headers: {
					accept: "application/rdap+json",
					"user-agent": "KukerHub/1.0 RDAP check",
				},
				signal: AbortSignal.timeout(timeoutMs),
			});
			lastError = null;
			break;
		} catch (error) {
			lastError = error;
			if (attempt < 2) {
				await new Promise((resolve) => setTimeout(resolve, 400));
			}
		}
	}
	if (!response) {
		throw new Error(
			`RDAP tidak terjangkau untuk ${name}: ${lastError instanceof Error ? lastError.message : "jaringan gagal"}`,
		);
	}
	if (response.status === 404) {
		return {
			domain: name,
			available: true,
			source: "rdap",
			registrar: null,
			status: [],
			expiresAt: null,
			checkedAt,
			note: "Tidak ditemukan di RDAP, kemungkinan tersedia. Kepastian hanya dari registrar saat order. Pembelian domain belum tersambung di KukerHub.",
			purchaseConnected: false,
		};
	}
	if (!response.ok) {
		throw new Error(
			`RDAP menjawab ${response.status} untuk ${name}, hasil belum bisa dipastikan.`,
		);
	}
	const data = (await response.json()) as RdapResponse;
	const registrar =
		data.entities
			?.find((e) => e.roles?.includes("registrar"))
			?.vcardArray?.[1]?.find((v) => v[0] === "fn")?.[3] ?? null;
	const expiresAt =
		data.events?.find((e) => e.eventAction === "expiration")?.eventDate ?? null;
	return {
		domain: name,
		available: false,
		source: "rdap",
		registrar,
		status: data.status ?? [],
		expiresAt,
		checkedAt,
		note: "Sudah terdaftar menurut RDAP registry.",
		purchaseConnected: false,
	};
}
