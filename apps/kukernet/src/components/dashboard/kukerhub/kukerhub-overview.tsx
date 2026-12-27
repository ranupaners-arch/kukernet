import { Receipt, Server, Users, Wallet } from "lucide-react";
import { Badge } from "~/components/ui/badge";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "~/components/ui/card";
import { Separator } from "~/components/ui/separator";
import { fmtDateOnly, fmtIdr } from "~/lib/kuker-format";
import { KukerHubActivityChart } from "../kukerkey/kuker-charts";
import { StatCard } from "../kukerkey/kukerkey-extra";
import {
	customerNameOf,
	Empty,
	type KukerHubDash,
	type KukerHubSummary,
	planNameOf,
	StatusBadge,
} from "./kukerhub-shared";
import { ShowKukerHubAccounts } from "./show-kukerhub-accounts";

export function RingkasanSection({
	d,
	s,
}: {
	d: KukerHubDash;
	s: KukerHubSummary;
}) {
	const cards = [
		{ label: "Pelanggan aktif", value: String(d.stats.customers), icon: Users },
		{
			label: "Layanan aktif",
			value: String(d.stats.activeServices),
			icon: Server,
		},
		{
			label: "Tagihan belum dibayar",
			value: String(d.stats.unpaidInvoices),
			hint: fmtIdr(d.stats.unpaidAmount),
			icon: Receipt,
		},
		{
			label: "Pendapatan bulan ini",
			value: fmtIdr(d.stats.revenueThisMonth),
			icon: Wallet,
		},
	];
	return (
		<div className="flex flex-col gap-4">
			<div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
				{cards.map((card) => (
					<StatCard key={card.label} {...card} />
				))}
			</div>
			<KukerHubActivityChart
				customers={d.customers}
				services={d.services}
				invoices={d.invoices}
				days={14}
			/>
			<div className="grid gap-4 lg:grid-cols-2">
				<Card>
					<CardHeader>
						<CardTitle>Layanan terbaru</CardTitle>
					</CardHeader>
					<CardContent>
						{d.services.length === 0 ? (
							<Empty text="Belum ada layanan." />
						) : (
							d.services.slice(0, 5).map((x) => (
								<div
									key={x.id}
									className="flex items-center justify-between gap-3 border-b py-2.5 last:border-0"
								>
									<div className="min-w-0">
										<p className="truncate text-sm font-medium">{x.label}</p>
										<p className="truncate text-xs text-muted-foreground">
											{customerNameOf(d, x.customerId)} ·{" "}
											{planNameOf(d, x.planId)} · jatuh tempo{" "}
											{fmtDateOnly(x.dueDate)}
										</p>
									</div>
									<StatusBadge status={x.status} />
								</div>
							))
						)}
					</CardContent>
				</Card>
				<Card>
					<CardHeader>
						<CardTitle>Perlu perhatian</CardTitle>
					</CardHeader>
					<CardContent>
						{[
							["Tagihan belum dibayar", String(d.stats.unpaidInvoices)],
							["Tiket terbuka", String(d.stats.openTickets)],
							[
								"QRIS",
								s.payment.configured
									? `Tersambung · ${s.payment.environment}`
									: "Belum diset",
							],
						].map(([label, value], i) => (
							<div key={label}>
								{i > 0 ? <Separator /> : null}
								<div className="flex items-center justify-between gap-3 py-2.5">
									<span className="min-w-0 truncate text-sm">{label}</span>
									<Badge
										variant="outline"
										className="shrink-0 whitespace-nowrap"
									>
										{value}
									</Badge>
								</div>
							</div>
						))}
					</CardContent>
				</Card>
			</div>
		</div>
	);
}

// Pelanggan daftar dan mengelola akunnya sendiri; admin hanya melihat.
export function PelangganSection({ d }: { d: KukerHubDash }) {
	return (
		<div className="flex flex-col gap-4">
			<ShowKukerHubAccounts />
			<Card>
				<CardHeader>
					<CardTitle>Pelanggan ({d.customers.length})</CardTitle>
					<CardDescription>
						Pelanggan daftar sendiri di hub.kukerjain.dev.
					</CardDescription>
				</CardHeader>
				<CardContent>
					{d.customers.length === 0 ? (
						<Empty text="Belum ada pelanggan." />
					) : (
						d.customers.map((c) => (
							<div
								key={c.id}
								className="flex flex-wrap items-center justify-between gap-2 border-b py-3 last:border-0"
							>
								<div className="min-w-0">
									<p className="truncate text-sm font-medium">{c.name}</p>
									<p className="truncate text-xs text-muted-foreground">
										{c.email}
										{c.phone ? ` · ${c.phone}` : ""} · sejak{" "}
										{fmtDateOnly(c.createdAt)}
									</p>
								</div>
								<StatusBadge status={c.status} />
							</div>
						))
					)}
				</CardContent>
			</Card>
		</div>
	);
}

// Paket dan harga mengikuti katalog KukerHub; tidak diubah dari sini.
export function PaketSection({ d }: { d: KukerHubDash }) {
	return (
		<div className="flex flex-col gap-4">
			<p className="text-sm text-muted-foreground">
				Paket yang dijual ke pelanggan.
			</p>
			<div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
				{d.plans.length === 0 ? (
					<Card>
						<CardContent className="p-4">
							<Empty text="Belum ada paket." />
						</CardContent>
					</Card>
				) : (
					d.plans.map((p) => (
						<Card key={p.id}>
							<CardContent className="flex flex-col gap-2 p-4">
								<div className="flex items-start justify-between gap-2">
									<p className="min-w-0 text-sm font-semibold break-words">
										{p.name}
									</p>
									<StatusBadge status={p.active} />
								</div>
								<p className="text-lg font-semibold">
									{fmtIdr(p.priceRupiah)}
									<span className="text-xs font-normal text-muted-foreground">
										/bulan
									</span>
								</p>
								{p.specs ? (
									<p className="text-sm text-muted-foreground">{p.specs}</p>
								) : null}
								<p className="text-xs text-muted-foreground">
									Bandwidth {p.bandwidthGb} GB · Storage {p.storageGb} GB · CPU{" "}
									{p.cpuCores} core
								</p>
							</CardContent>
						</Card>
					))
				)}
			</div>
		</div>
	);
}
