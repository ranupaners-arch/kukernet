// Struktur meniru dashboard admin KukerKey, lihat
// docs/kukerkey-dashboard-map.md. Halaman tanpa endpoint Admin API
// tampil sebagai kerangka jujur bertanda belum tersambung.
//
// Sidebar digabung per docs/plan-audit-sidebar.md: beberapa section
// jadi tab di satu item nav (Ringkasan, Marketing, Pengaturan,
// Developer, Layanan KukerHub, Tagihan KukerHub). Slug section lama
// tidak dihapus, semuanya tetap membuka halaman yang benar.
export const KUKERKEY_SECTIONS = [
	{ slug: "ringkasan", label: "Ringkasan" },
	{ slug: "dokumentasi", label: "Dokumentasi API" },
	{ slug: "integrasi", label: "Integrations" },
	{ slug: "playground", label: "Playground" },
	{ slug: "kuota-gratis", label: "Token gratis" },
	{ slug: "paket", label: "Paket Token" },
	{ slug: "user", label: "Users" },
	{ slug: "virtual-keys", label: "Virtual Keys" },
	{ slug: "model-provider", label: "Kelola Model" },
	{ slug: "provider", label: "Kelola Provider" },
	{ slug: "monitor", label: "Monitor Model" },
	{ slug: "pembayaran", label: "Pembayaran" },
	{ slug: "usage-margin", label: "Pemakaian dan Margin" },
	{ slug: "request-logs", label: "Request Logs" },
	{ slug: "tiket", label: "Tiket Support" },
	{ slug: "marketing", label: "Marketing" },
	{ slug: "system-logs", label: "System Logs" },
	// Slug lama: isinya pengaturan umum + payment provider, jadi tab
	// Umum/Payment provider di item Pengaturan.
	{ slug: "pengaturan-sistem", label: "Pengaturan" },
	// Slug lama: isinya form kunci Admin API, jadi tab Kunci Admin API
	// di item Pengaturan.
	{ slug: "pengaturan", label: "Pengaturan" },
] as const;

export const KUKERHUB_SECTIONS = [
	{ slug: "ringkasan", label: "Ringkasan" },
	{ slug: "pelanggan", label: "Pelanggan" },
	{ slug: "paket", label: "Paket" },
	{ slug: "layanan", label: "Layanan" },
	{ slug: "domain", label: "Domain" },
	{ slug: "tagihan", label: "Tagihan" },
	{ slug: "kuota-metering", label: "Kuota dan Pemakaian" },
	{ slug: "support", label: "Support" },
	{ slug: "pengaturan", label: "QRIS Sumopod" },
] as const;

export type KukerKeySection = (typeof KUKERKEY_SECTIONS)[number]["slug"];
export type KukerHubSection = (typeof KUKERHUB_SECTIONS)[number]["slug"];

// Tab Marketing yang memfilter isi MarketingSection. Tab Paket Token
// dan Token gratis memakai section paket/kuota-gratis yang sudah ada.
export const KUKERKEY_MARKETING_TABS = [
	"kupon",
	"pengumuman",
	"afiliasi",
] as const;
export type KukerKeyMarketingTab = (typeof KUKERKEY_MARKETING_TABS)[number];

export const isKukerKeyMarketingTab = (
	value: unknown,
): value is KukerKeyMarketingTab =>
	typeof value === "string" &&
	(KUKERKEY_MARKETING_TABS as readonly string[]).includes(value);

// Tab Pengaturan di section pengaturan-sistem. Tab Kunci Admin API
// memakai section pengaturan yang sudah ada.
export const KUKERKEY_PENGATURAN_TABS = ["umum", "payment"] as const;
export type KukerKeyPengaturanTab = (typeof KUKERKEY_PENGATURAN_TABS)[number];

export const isKukerKeyPengaturanTab = (
	value: unknown,
): value is KukerKeyPengaturanTab =>
	typeof value === "string" &&
	(KUKERKEY_PENGATURAN_TABS as readonly string[]).includes(value);

export const isKukerKeySection = (value: unknown): value is KukerKeySection =>
	typeof value === "string" &&
	KUKERKEY_SECTIONS.some((section) => section.slug === value);

export const isKukerHubSection = (value: unknown): value is KukerHubSection =>
	typeof value === "string" &&
	KUKERHUB_SECTIONS.some((section) => section.slug === value);

// Slug lama yang section-nya sudah digabung atau dihapus jatuh ke
// penggantinya, bukan error. Harga digabung ke Model & Harga;
// Paket dan Kuota serta Support kembali ke Ringkasan.
export const resolveKukerKeySection = (
	value: unknown,
): KukerKeySection | undefined => {
	if (isKukerKeySection(value)) return value;
	if (value === "harga") return "model-provider";
	if (value === "paket-kuota") return "paket";
	if (value === "support") return "tiket";
	return undefined;
};

export const kukerKeySectionLabel = (slug: KukerKeySection): string =>
	KUKERKEY_SECTIONS.find((section) => section.slug === slug)?.label ?? slug;

export const kukerHubSectionLabel = (slug: KukerHubSection): string =>
	KUKERHUB_SECTIONS.find((section) => section.slug === slug)?.label ?? slug;
