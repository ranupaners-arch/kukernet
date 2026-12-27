import { Gauge, Globe, QrCode, Receipt, Server } from "lucide-react";
import { useEffect, useState } from "react";
import { KukerFrame } from "~/components/dashboard/kuker-frame";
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
	useEffect(() => {
		document.title = `KukerHub · ${kukerHubSectionLabel(section)} · KukerNet`;
	}, [section]);

	const tabs = kukerHubTabBar(section);
	const frame = (body: React.ReactNode) => (
		<KukerFrame
			icon={Server}
			title={kukerHubSectionLabel(section)}
			tabs={tabs ? <KukerTabs items={tabs} /> : undefined}
		>
			{body}
		</KukerFrame>
	);

	if (dash.isLoading || summary.isLoading)
		return frame(<KukerPageSkeleton label="KukerHub" />);
	if (dash.error || !dash.data || !summary.data)
		return frame(
			<p className="text-sm text-destructive">
				KukerHub belum bisa dimuat. {dash.error?.message ?? ""}
			</p>,
		);
	const d = dash.data;
	const s = summary.data;

	return frame(
		<>
			{section === "ringkasan" ? (
				<RingkasanSection d={d} s={s} />
			) : section === "pelanggan" ? (
				<PelangganSection d={d} />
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
				<SupportSection d={d} />
			) : (
				<PengaturanSection d={d} s={s} askConfirm={setConfirm} />
			)}
			<AlertDialog
				open={confirm !== null}
				onOpenChange={(open) => {
					if (!open) setConfirm(null);
				}}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>{confirm?.title}</AlertDialogTitle>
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
