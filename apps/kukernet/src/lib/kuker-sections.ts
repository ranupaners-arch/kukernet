export const KUKERKEY_SECTIONS = [
	{ slug: "ringkasan", label: "Ringkasan" },
	{ slug: "user", label: "Pengguna" },
	{ slug: "model-provider", label: "Model & Harga" },
	{ slug: "pembayaran", label: "Pembayaran" },
	{ slug: "usage-margin", label: "Pemakaian dan Margin" },
	{ slug: "pengaturan", label: "Kunci Admin API" },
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
	if (value === "paket-kuota" || value === "support") return "ringkasan";
	return undefined;
};

export const kukerKeySectionLabel = (slug: KukerKeySection): string =>
	KUKERKEY_SECTIONS.find((section) => section.slug === slug)?.label ?? slug;

export const kukerHubSectionLabel = (slug: KukerHubSection): string =>
	KUKERHUB_SECTIONS.find((section) => section.slug === slug)?.label ?? slug;
