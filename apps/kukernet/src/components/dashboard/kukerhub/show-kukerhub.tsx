import {
	Gauge,
	Globe,
	LayoutGrid,
	LifeBuoy,
	type LucideIcon,
	Package,
	QrCode,
	Receipt,
	Server,
	Users,
} from "lucide-react";
import { useEffect, useState } from "react";
import { KukerFrame } from "~/components/dashboard/kuker-frame";
import { KukerError } from "~/components/dashboard/kuker-shared-ui";
import { KukerPageSkeleton } from "~/components/dashboard/kuker-skeleton";
import {
	type KukerTabItem,
	KukerTabs,
} from "~/components/dashboard/kuker-tabs";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "~/components/ui/alert-dialog";
import {
	type KukerHubSection,
	kukerHubSectionLabel,
} from "~/lib/kuker-sections";
import { api } from "~/utils/api";
import {
	PengaturanSection,
	SupportSection,
	TagihanSection,
} from "./kukerhub-billing";
import {
	PaketSection,
	PelangganSection,
	RingkasanSection,
} from "./kukerhub-overview";
import {
	DomainSection,
	LayananSection,
	MeteringSection,
} from "./kukerhub-services";
import type { ConfirmRequest } from "./kukerhub-shared";

const SECTION_META: Record<
	KukerHubSection,
	{
		icon: LucideIcon;
		description: string;
		skeleton: "ringkasan" | "tabel" | "kartu" | "form";
	}
> = {
	ringkasan: {
		icon: LayoutGrid,
		description: "Pelanggan, layanan, tagihan, dan aktivitas terbaru.",
		skeleton: "ringkasan",
	},
	pelanggan: {
		icon: Users,
		description: "Akun pelanggan, metode login, sesi, dan kebijakan.",
		skeleton: "tabel",
	},
	support: {
		icon: LifeBuoy,
		description: "Tiket bantuan dari pelanggan.",
		skeleton: "tabel",
	},
	layanan: {
		icon: Server,
		description: "Layanan pelanggan dan container-nya.",
		skeleton: "tabel",
	},
	paket: {
		icon: Package,
		description:
			"Paket yang dijual ke pelanggan. Harga diubah di katalog KukerHub, bukan dari sini.",
		skeleton: "kartu",
	},
	domain: {
		icon: Globe,
		description:
			"Domain tercatat dan cek RDAP. Domain diubah pelanggan di dashboard-nya.",
		skeleton: "tabel",
	},
	tagihan: {
		icon: Receipt,
		description: "Tagihan pelanggan dan perpanjangan layanan.",
		skeleton: "tabel",
	},
	"kuota-metering": {
		icon: Gauge,
		description: "Kuota dan pemakaian per layanan.",
		skeleton: "kartu",
	},
	pengaturan: {
		icon: QrCode,
		description: "Koneksi QRIS dan status sambungan.",
		skeleton: "form",
	},
};

// Bar tab untuk section yang digabung jadi satu item sidebar:
// Layanan (Domain, Kuota) dan Tagihan (QRIS).
function kukerHubTabBar(section: KukerHubSection): KukerTabItem[] | null {
	const item = (
		label: string,
		icon: KukerTabItem["icon"],
		slug: KukerHubSection,
	): KukerTabItem => ({
		label,
		icon,
		to: "/dashboard/kukerhub",
		search: { section: slug },
		active: section === slug,
	});
	if (
		section === "layanan" ||
		section === "domain" ||
		section === "kuota-metering"
	) {
		return [
			item("Layanan", Server, "layanan"),
			item("Domain", Globe, "domain"),
			item("Kuota dan Pemakaian", Gauge, "kuota-metering"),
		];
	}
	if (section === "tagihan" || section === "pengaturan") {
		return [
			item("Tagihan", Receipt, "tagihan"),
			item("QRIS", QrCode, "pengaturan"),
		];
	}
	return null;
}

export function ShowKukerHub({
	section = "ringkasan",
}: {
	section?: KukerHubSection;
}) {
	const summary = api.kukerhub.summary.useQuery(undefined, {
		staleTime: 60_000,
	});
	const dash = api.kukerhub.dashboard.useQuery(undefined, {
		staleTime: 30_000,
	});
	const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
	const [confirmPending, setConfirmPending] = useState(false);
	useEffect(() => {
		document.title = `KukerHub · ${kukerHubSectionLabel(section)} · KukerNet`;
	}, [section]);

	const tabs = kukerHubTabBar(section);
	const frame = (body: React.ReactNode) => (
		<KukerFrame
			icon={SECTION_META[section].icon}
			title={kukerHubSectionLabel(section)}
			description={SECTION_META[section].description}
			tabs={tabs ? <KukerTabs items={tabs} /> : undefined}
		>
			{body}
		</KukerFrame>
	);

	if (dash.isLoading || summary.isLoading)
		return frame(
			<KukerPageSkeleton
				label={kukerHubSectionLabel(section)}
				variant={SECTION_META[section].skeleton}
			/>,
		);
	if (dash.error || !dash.data || !summary.data)
		return frame(
			<KukerError
				message={
					dash.error?.message ??
					summary.error?.message ??
					"KukerHub belum bisa dimuat."
				}
				onRetry={() => {
					dash.refetch();
					summary.refetch();
				}}
			/>,
		);
	const d = dash.data;
	const s = summary.data;

	return frame(
		<>
			{section === "ringkasan" ? (
				<RingkasanSection d={d} s={s} />
			) : section === "pelanggan" ? (
				<PelangganSection d={d} askConfirm={setConfirm} />
			) : section === "paket" ? (
				<PaketSection d={d} />
			) : section === "layanan" ? (
				<LayananSection d={d} s={s} askConfirm={setConfirm} />
			) : section === "domain" ? (
				<DomainSection d={d} />
			) : section === "tagihan" ? (
				<TagihanSection d={d} s={s} askConfirm={setConfirm} />
			) : section === "kuota-metering" ? (
				<MeteringSection d={d} />
			) : section === "support" ? (
				<SupportSection d={d} askConfirm={setConfirm} />
			) : (
				<PengaturanSection d={d} s={s} askConfirm={setConfirm} />
			)}
			<AlertDialog
				open={confirm !== null}
				onOpenChange={(open) => {
					if (!open && !confirmPending) setConfirm(null);
				}}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle className="break-words">
							{confirm?.title}
						</AlertDialogTitle>
						<AlertDialogDescription>
							{confirm?.description}
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Batal</AlertDialogCancel>
						<AlertDialogAction
							onClick={() => {
								confirm?.onConfirm();
								setConfirm(null);
							}}
						>
							{confirm?.actionLabel}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</>,
	);
}
