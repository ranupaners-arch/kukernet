import { Gauge, Globe, QrCode, Receipt, Server } from "lucide-react";
import { useEffect, useState } from "react";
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

	const header = (
		<header>
			<div className="flex flex-wrap items-center gap-2">
				<Server className="size-6 shrink-0 text-muted-foreground" />
				<h1 className="min-w-0 text-xl leading-tight font-semibold">
					KukerHub · {kukerHubSectionLabel(section)}
				</h1>
			</div>
		</header>
	);
	const tabs = kukerHubTabBar(section);

	if (dash.isLoading || summary.isLoading)
		return (
			<div className="flex min-w-0 flex-col gap-4">
				{header}
				{tabs ? <KukerTabs items={tabs} /> : null}
				<KukerPageSkeleton label="KukerHub" />
			</div>
		);
	if (dash.error || !dash.data || !summary.data)
		return (
			<div className="flex min-w-0 flex-col gap-4">
				{header}
				<p className="text-sm text-destructive">
					KukerHub belum bisa dimuat. {dash.error?.message ?? ""}
				</p>
			</div>
		);
	const d = dash.data;
	const s = summary.data;

	return (
		<div className="flex min-w-0 flex-col gap-4">
			{header}
			{tabs ? <KukerTabs items={tabs} /> : null}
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
		</div>
	);
}
