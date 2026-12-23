export const KUKERKEY_SECTIONS = [
	{ slug: "ringkasan", label: "Ringkasan" },
	{ slug: "user", label: "User" },
	{ slug: "model-provider", label: "Model dan Provider" },
	{ slug: "harga", label: "Harga" },
	{ slug: "paket-kuota", label: "Paket dan Kuota" },
	{ slug: "pembayaran", label: "Pembayaran" },
	{ slug: "usage-margin", label: "Usage dan Margin" },
	{ slug: "support", label: "Support" },
	{ slug: "pengaturan", label: "Pengaturan" },
] as const;

export const KUKERHUB_SECTIONS = [
	{ slug: "ringkasan", label: "Ringkasan" },
	{ slug: "pelanggan", label: "Pelanggan" },
	{ slug: "paket", label: "Paket" },
	{ slug: "layanan", label: "Layanan" },
	{ slug: "domain", label: "Domain" },
	{ slug: "tagihan", label: "Tagihan" },
	{ slug: "kuota-metering", label: "Kuota dan Metering" },
	{ slug: "support", label: "Support" },
	{ slug: "pengaturan", label: "Pengaturan" },
] as const;

export type KukerKeySection = (typeof KUKERKEY_SECTIONS)[number]["slug"];
export type KukerHubSection = (typeof KUKERHUB_SECTIONS)[number]["slug"];

export const isKukerKeySection = (value: unknown): value is KukerKeySection =>
	typeof value === "string" &&
	KUKERKEY_SECTIONS.some((section) => section.slug === value);

export const isKukerHubSection = (value: unknown): value is KukerHubSection =>
	typeof value === "string" &&
	KUKERHUB_SECTIONS.some((section) => section.slug === value);

export const kukerKeySectionLabel = (slug: KukerKeySection): string =>
	KUKERKEY_SECTIONS.find((section) => section.slug === slug)?.label ?? slug;

export const kukerHubSectionLabel = (slug: KukerHubSection): string =>
	KUKERHUB_SECTIONS.find((section) => section.slug === slug)?.label ?? slug;
