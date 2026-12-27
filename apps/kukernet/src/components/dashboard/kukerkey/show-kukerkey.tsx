import {
	Activity,
	BookOpen,
	Boxes,
	ChartColumn,
	ClipboardList,
	FlaskConical,
	Gift,
	KeyRound,
	LayoutGrid,
	LifeBuoy,
	type LucideIcon,
	Megaphone,
	Network,
	Package,
	Plug,
	ScrollText,
	Settings,
	Share2,
	TicketPercent,
	Users,
	Wallet,
} from "lucide-react";
import { useEffect } from "react";
import { KukerFrame } from "~/components/dashboard/kuker-frame";
import { KukerError } from "~/components/dashboard/kuker-shared-ui";
import { KukerPageSkeleton } from "~/components/dashboard/kuker-skeleton";
import {
	type KukerTabItem,
	KukerTabs,
} from "~/components/dashboard/kuker-tabs";
import { Button } from "~/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "~/components/ui/card";
import {
	isKukerKeyMarketingTab,
	isKukerKeyPengaturanTab,
	type KukerKeySection,
	kukerKeySectionLabel,
} from "~/lib/kuker-sections";
import { api } from "~/utils/api";
import {
	AdapterSettingsSection,
	FreeQuotaSection,
	MonitorSection,
	PlaygroundSection,
} from "./kukerkey-actions";
import { DokumentasiSection, IntegrasiSection } from "./kukerkey-docs";
import {
	MarketingSection,
	PaketSection,
	ProviderSection,
	RequestLogsSection,
	SystemLogsSection,
	TiketSection,
	VirtualKeysSection,
} from "./kukerkey-extra";
import {
	AdapterConfigCard,
	ConnectionsCard,
	ModelHargaSection,
	PembayaranSection,
	Ringkasan,
	UsageSection,
	UserSection,
} from "./kukerkey-sections";

// Bar tab untuk section yang digabung jadi satu item sidebar.
function kukerKeyTabBar(
	section: KukerKeySection,
	tab?: string,
): KukerTabItem[] | null {
	const item = (
		label: string,
		icon: KukerTabItem["icon"],
		search: Record<string, string | undefined>,
		active: boolean,
	): KukerTabItem => ({
		label,
		icon,
		to: "/dashboard/kukerkey",
		search,
		active,
	});
	if (section === "ringkasan" || section === "usage-margin") {
		return [
			item(
				"Ringkasan",
				LayoutGrid,
				{ section: "ringkasan" },
				section === "ringkasan",
			),
			item(
				"Pemakaian dan Margin",
				ChartColumn,
				{ section: "usage-margin" },
				section === "usage-margin",
			),
		];
	}
	if (
		section === "marketing" ||
		section === "paket" ||
		section === "kuota-gratis"
	) {
		return [
			item(
				"Kupon",
				TicketPercent,
				{ section: "marketing", tab: "kupon" },
				section === "marketing" && tab === "kupon",
			),
			item("Paket Token", Package, { section: "paket" }, section === "paket"),
			item(
				"Token gratis",
				Gift,
				{ section: "kuota-gratis" },
				section === "kuota-gratis",
			),
			item(
				"Pengumuman",
				Megaphone,
				{ section: "marketing", tab: "pengumuman" },
				section === "marketing" && tab === "pengumuman",
			),
			item(
				"Afiliasi",
				Share2,
				{ section: "marketing", tab: "afiliasi" },
				section === "marketing" && tab === "afiliasi",
			),
		];
	}
	if (section === "pengaturan-sistem" || section === "pengaturan") {
		return [
			item(
				"Umum",
				Settings,
				{ section: "pengaturan-sistem", tab: "umum" },
				section === "pengaturan-sistem" && tab !== "payment",
			),
			item(
				"Penyedia pembayaran",
				Wallet,
				{ section: "pengaturan-sistem", tab: "payment" },
				section === "pengaturan-sistem" && tab === "payment",
			),
			item(
				"Koneksi",
				KeyRound,
				{ section: "pengaturan" },
				section === "pengaturan",
			),
		];
	}
	if (
		section === "playground" ||
		section === "dokumentasi" ||
		section === "integrasi"
	) {
		return [
			item(
				"Playground",
				FlaskConical,
				{ section: "playground" },
				section === "playground",
			),
			item(
				"Dokumentasi API",
				BookOpen,
				{ section: "dokumentasi" },
				section === "dokumentasi",
			),
			item(
				"Integrasi",
				Plug,
				{ section: "integrasi" },
				section === "integrasi",
			),
		];
	}
	return null;
}

// Ikon + deskripsi per section, pola header Projects (ikon judul
// sesuai section, bukan satu ikon untuk semua).
const SECTION_META: Record<
	KukerKeySection,
	{ icon: LucideIcon; description: string }
> = {
	ringkasan: {
		icon: LayoutGrid,
		description: "Pengguna, request, pendapatan, dan pembayaran terakhir.",
	},
	"usage-margin": {
		icon: ChartColumn,
		description: "Pemakaian, pendapatan, modal, dan margin per hari.",
	},
	user: { icon: Users, description: "Pengguna, saldo, dan status akun." },
	"virtual-keys": {
		icon: KeyRound,
		description: "Kunci API pelanggan dan pemakaiannya.",
	},
	pembayaran: {
		icon: Wallet,
		description: "Pembayaran pelanggan dan statusnya.",
	},
	tiket: { icon: LifeBuoy, description: "Tiket bantuan dari pelanggan." },
	marketing: {
		icon: Megaphone,
		description: "Kupon, paket token, token gratis, pengumuman, dan afiliasi.",
	},
	paket: {
		icon: Package,
		description: "Paket token yang dijual ke pelanggan.",
	},
	"kuota-gratis": {
		icon: Gift,
		description: "Kuota token gratis harian untuk pengguna baru.",
	},
	"model-provider": {
		icon: Boxes,
		description: "Model, modal, harga jual, dan status aktif.",
	},
	provider: {
		icon: Network,
		description: "Provider upstream dan status sambungannya.",
	},
	monitor: {
		icon: Activity,
		description: "Kesehatan model dari log request 7 hari terakhir.",
	},
	"request-logs": {
		icon: ScrollText,
		description: "Log request pelanggan, latensi, dan margin.",
	},
	"system-logs": {
		icon: ClipboardList,
		description: "Audit admin dan kejadian keamanan.",
	},
	"pengaturan-sistem": {
		icon: Settings,
		description: "Markup bawaan, katalog, dan pembayaran.",
	},
	pengaturan: {
		icon: KeyRound,
		description: "Koneksi adapter KukerKey.",
	},
	playground: {
		icon: FlaskConical,
		description: "Coba model langsung dari panel.",
	},
	dokumentasi: {
		icon: BookOpen,
		description: "Dokumentasi API untuk pelanggan.",
	},
	integrasi: {
		icon: Plug,
		description: "Panduan menyambungkan alat ke KukerKey.",
	},
};

const SKELETON_VARIANT: Partial<
	Record<KukerKeySection, "ringkasan" | "tabel" | "kartu" | "form">
> = {
	ringkasan: "ringkasan",
	"usage-margin": "ringkasan",
	monitor: "ringkasan",
	paket: "kartu",
	marketing: "kartu",
	"pengaturan-sistem": "form",
	pengaturan: "form",
	playground: "form",
};

// Data yang diambil per section aktif; dokumentasi/integrasi statis.
const PART_BY_SECTION: Partial<
	Record<
		KukerKeySection,
		| "ringkasan"
		| "usage"
		| "user"
		| "virtual-keys"
		| "model"
		| "provider"
		| "paket"
		| "pembayaran"
		| "request-logs"
		| "tiket"
		| "marketing"
		| "system-logs"
		| "pengaturan-sistem"
		| "kuota-gratis"
		| "monitor"
		| "playground"
		| "none"
	>
> = {
	ringkasan: "ringkasan",
	"usage-margin": "usage",
	user: "user",
	"virtual-keys": "virtual-keys",
	"model-provider": "model",
	provider: "provider",
	paket: "paket",
	pembayaran: "pembayaran",
	"request-logs": "request-logs",
	tiket: "tiket",
	marketing: "marketing",
	"system-logs": "system-logs",
	"pengaturan-sistem": "pengaturan-sistem",
	"kuota-gratis": "kuota-gratis",
	monitor: "monitor",
	playground: "playground",
	pengaturan: "none",
};

export function ShowKukerKey({
	section = "ringkasan",
	tab,
}: {
	section?: KukerKeySection;
	tab?: string;
}) {
	const part = PART_BY_SECTION[section];
	const { data, isLoading, error, refetch } = api.kukerkey.dashboard.useQuery(
		{ part },
		{ enabled: part !== undefined, staleTime: 30_000 },
	);
	useEffect(() => {
		document.title = `KukerKey · ${kukerKeySectionLabel(section)} · KukerNet`;
	}, [section]);

	const tabs = kukerKeyTabBar(section, tab);
	const frame = (body: React.ReactNode) => (
		<KukerFrame
			icon={SECTION_META[section].icon}
			title={kukerKeySectionLabel(section)}
			description={SECTION_META[section].description}
			tabs={tabs ? <KukerTabs items={tabs} /> : undefined}
		>
			{body}
		</KukerFrame>
	);

	// Halaman statis tidak menunggu query apa pun.
	if (section === "dokumentasi") return frame(<DokumentasiSection />);
	if (section === "integrasi") return frame(<IntegrasiSection />);
	if (isLoading)
		return frame(
			<KukerPageSkeleton
				label={kukerKeySectionLabel(section)}
				variant={SKELETON_VARIANT[section] ?? "tabel"}
			/>,
		);
	if (error || !data)
		return frame(
			<KukerError
				message={error?.message ?? "KukerKey belum bisa dimuat."}
				onRetry={() => refetch()}
			/>,
		);
	// Error adapter (429/500/timeout) ditampilkan apa adanya + coba
	// lagi, BUKAN "Belum dikonfigurasi".
	if (data.errors.adapter && section !== "pengaturan")
		return frame(
			<KukerError message={data.errors.adapter} onRetry={() => refetch()} />,
		);

	return frame(
		section === "playground" ? (
			<PlaygroundSection data={data} />
		) : section === "kuota-gratis" ? (
			<FreeQuotaSection data={data} />
		) : section === "monitor" ? (
			<MonitorSection data={data} />
		) : section === "pengaturan" ? (
			<div className="grid gap-4 lg:grid-cols-2">
				<AdapterConfigCard data={data} />
				<ConnectionsCard data={data} />
			</div>
		) : !data.configured ? (
			<div className="grid gap-4 xl:grid-cols-2">
				<Card>
					<CardHeader>
						<CardTitle>Belum dikonfigurasi</CardTitle>
						<CardDescription className="leading-5">
							Isi URL dan token admin.
						</CardDescription>
					</CardHeader>
					<CardContent>
						<Button asChild>
							<a href="/dashboard/kukerkey?section=pengaturan">Isi koneksi</a>
						</Button>
					</CardContent>
				</Card>
				<ConnectionsCard data={data} />
			</div>
		) : section === "ringkasan" ? (
			<Ringkasan data={data} />
		) : section === "paket" ? (
			<PaketSection data={data} />
		) : section === "user" ? (
			<UserSection data={data} />
		) : section === "virtual-keys" ? (
			<VirtualKeysSection data={data} />
		) : section === "model-provider" ? (
			<ModelHargaSection data={data} />
		) : section === "provider" ? (
			<ProviderSection data={data} />
		) : section === "pembayaran" ? (
			<PembayaranSection data={data} />
		) : section === "request-logs" ? (
			<RequestLogsSection data={data} />
		) : section === "tiket" ? (
			<TiketSection data={data} />
		) : section === "marketing" ? (
			<MarketingSection
				data={data}
				tab={isKukerKeyMarketingTab(tab) ? tab : "kupon"}
			/>
		) : section === "system-logs" ? (
			<SystemLogsSection data={data} />
		) : section === "pengaturan-sistem" ? (
			<AdapterSettingsSection
				data={data}
				tab={isKukerKeyPengaturanTab(tab) ? tab : "umum"}
			/>
		) : (
			<UsageSection data={data} />
		),
	);
}
