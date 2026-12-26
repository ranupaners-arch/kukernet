import type { inferRouterOutputs } from "@trpc/server";
import {
	Activity,
	BookOpen,
	ChartColumn,
	CircleDollarSign,
	FlaskConical,
	Gift,
	KeyRound,
	LayoutGrid,
	Megaphone,
	Package,
	Plug,
	Settings,
	Share2,
	TicketPercent,
	TriangleAlert,
	Users,
	Wallet,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { AppRouter } from "@/server/api/root";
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
	AlertDialogTrigger,
} from "~/components/ui/alert-dialog";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Separator } from "~/components/ui/separator";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "~/components/ui/table";
import {
	isKukerKeyMarketingTab,
	isKukerKeyPengaturanTab,
	type KukerKeySection,
	kukerKeySectionLabel,
} from "~/lib/kuker-sections";
import { api } from "~/utils/api";
import { KukerKeyTrafficChart } from "./kuker-charts";
import {
	AdapterSettingsSection,
	FreeQuotaSection,
	isAdapter,
	ModelActions,
	MonitorSection,
	PaymentActions,
	PlaygroundSection,
	UserActions,
} from "./kukerkey-actions";
import { DokumentasiSection, IntegrasiSection } from "./kukerkey-docs";
import {
	fmtDate,
	fmtIdr,
	fmtIdrPrecise,
	fmtNum,
	MarketingSection,
	PaketSection,
	PartError,
	PengaturanSistemSection,
	ProviderSection,
	RequestLogsSection,
	StatCard,
	SystemLogsSection,
	TiketSection,
	VirtualKeysSection,
} from "./kukerkey-extra";

type Dashboard = inferRouterOutputs<AppRouter>["kukerkey"]["dashboard"];

function StatusRow({ label, ready }: { label: string; ready: boolean }) {
	return (
		<div className="flex items-center justify-between gap-3 py-3">
			<span className="min-w-0 text-sm leading-snug">{label}</span>
			<Badge
				className="shrink-0 whitespace-nowrap"
				variant={ready ? "default" : "outline"}
			>
				{ready ? "Tersambung" : "Belum diset"}
			</Badge>
		</div>
	);
}

function ConnectionsCard({ data }: { data: Dashboard }) {
	return (
		<Card>
			<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
				<CardTitle>Sambungan</CardTitle>
				<CardDescription className="leading-5">
					Nilai rahasia tidak ditampilkan.
				</CardDescription>
			</CardHeader>
			<CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
				<StatusRow
					label="Adapter router sendiri"
					ready={data.connections.adapterConfigured}
				/>
				<Separator />
				<StatusRow
					label="Admin API SumoRouter (legacy baca-saja)"
					ready={data.connections.legacyConfigured}
				/>
				<Separator />
				<StatusRow label="Sumber data" ready={data.configured} />
			</CardContent>
		</Card>
	);
}

function AdapterConfigCard({ data }: { data: Dashboard }) {
	const utils = api.useUtils();
	const [adapterUrl, setAdapterUrl] = useState("");
	const [adapterToken, setAdapterToken] = useState("");
	const [msg, setMsg] = useState("");
	const invalidate = () => {
		utils.kukerkey.dashboard.invalidate();
		utils.kukerkey.summary.invalidate();
	};
	const save = api.kukerkey.adapterConfigSave.useMutation({
		onSuccess: () => {
			invalidate();
			setAdapterToken("");
			setMsg("Konfigurasi adapter tersimpan, token terenkripsi.");
		},
		onError: (e) => setMsg(e.message),
	});
	const remove = api.kukerkey.adapterConfigDelete.useMutation({
		onSuccess: () => {
			invalidate();
			setMsg("Konfigurasi adapter dihapus.");
		},
		onError: (e) => setMsg(e.message),
	});
	const configured = data.connections.adapterConfigured;
	return (
		<Card>
			<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
				<CardTitle>Adapter router sendiri</CardTitle>
				<CardDescription className="leading-5">
					Token terenkripsi, tidak ditampilkan lagi. Kosongkan kolom = nilai
					lama.
				</CardDescription>
			</CardHeader>
			<CardContent className="flex flex-col gap-3 p-4 pt-0 sm:p-6 sm:pt-0">
				<p className="text-sm text-muted-foreground">
					Status:{" "}
					{configured
						? `tersambung (${data.connections.adapterTokenMasked ?? "••••"})`
						: "belum lengkap"}{" "}
					· host {data.connections.adapterUrlHost || "-"} · sumber:{" "}
					{data.connections.adapterSource === "database"
						? "form ini"
						: data.connections.adapterSource === "env"
							? "pengaturan server"
							: "belum ada"}
				</p>
				<div className="flex min-w-0 flex-col gap-1.5">
					<Label className="text-xs">URL adapter</Label>
					<Input
						autoComplete="off"
						aria-label="URL adapter KukerKey"
						placeholder={
							data.connections.adapterUrlHost
								? `Sudah terisi (${data.connections.adapterUrlHost}), isi untuk mengganti`
								: "https://adapter.contoh.dev"
						}
						value={adapterUrl}
						onChange={(e) => setAdapterUrl(e.target.value)}
					/>
				</div>
				<div className="flex min-w-0 flex-col gap-1.5">
					<Label className="text-xs">Token admin adapter</Label>
					<Input
						type="password"
						autoComplete="off"
						aria-label="Token admin adapter KukerKey"
						placeholder={
							configured
								? "Sudah terisi, isi untuk mengganti"
								: "Tempel token admin adapter"
						}
						value={adapterToken}
						onChange={(e) => setAdapterToken(e.target.value)}
					/>
				</div>
				<div className="flex flex-wrap gap-2">
					<Button
						disabled={save.isPending}
						onClick={() =>
							save.mutate({
								adapterUrl: adapterUrl || undefined,
								adapterToken: adapterToken || undefined,
							})
						}
					>
						Simpan adapter
					</Button>
					<AlertDialog>
						<AlertDialogTrigger asChild>
							<Button
								variant="outline"
								disabled={remove.isPending || !configured}
							>
								Hapus adapter
							</Button>
						</AlertDialogTrigger>
						<AlertDialogContent>
							<AlertDialogHeader>
								<AlertDialogTitle>Hapus konfigurasi adapter?</AlertDialogTitle>
								<AlertDialogDescription>
									Dashboard jatuh ke legacy baca-saja bila kuncinya ada. Data
									adapter tidak dihapus.
								</AlertDialogDescription>
							</AlertDialogHeader>
							<AlertDialogFooter>
								<AlertDialogCancel>Batal</AlertDialogCancel>
								<AlertDialogAction onClick={() => remove.mutate()}>
									Hapus adapter
								</AlertDialogAction>
							</AlertDialogFooter>
						</AlertDialogContent>
					</AlertDialog>
				</div>
				{msg ? <p className="text-sm text-muted-foreground">{msg}</p> : null}
			</CardContent>
		</Card>
	);
}

function AdminConfigCard({ data }: { data: Dashboard }) {
	const utils = api.useUtils();
	const [adminApiKey, setAdminApiKey] = useState("");
	const [msg, setMsg] = useState("");
	const invalidate = () => {
		utils.kukerkey.dashboard.invalidate();
		utils.kukerkey.summary.invalidate();
	};
	const adminConfigSave = api.kukerkey.adminConfigSave.useMutation({
		onSuccess: () => {
			invalidate();
			setAdminApiKey("");
			setMsg("Kunci legacy tersimpan terenkripsi.");
		},
		onError: (e) => setMsg(e.message),
	});
	const adminConfigDelete = api.kukerkey.adminConfigDelete.useMutation({
		onSuccess: () => {
			invalidate();
			setMsg("Kunci legacy dihapus.");
		},
		onError: (e) => setMsg(e.message),
	});
	const configured = data.connections.legacyConfigured;
	return (
		<Card>
			<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
				<CardTitle>SumoRouter legacy (baca-saja)</CardTitle>
				<CardDescription className="leading-5">
					Fallback baca-saja + sumber katalog modal. Tidak ada tulis ke
					SumoRouter.
				</CardDescription>
			</CardHeader>
			<CardContent className="flex flex-col gap-3 p-4 pt-0 sm:p-6 sm:pt-0">
				<p className="text-sm text-muted-foreground">
					Status:{" "}
					{configured
						? `terisi (${data.connections.legacyKeyMasked ?? "••••"})`
						: "belum diisi"}{" "}
					· host {data.connections.legacyBaseUrlHost} · sumber:{" "}
					{data.connections.legacySource === "database"
						? "form ini"
						: data.connections.legacySource === "env"
							? "pengaturan server"
							: "belum ada"}
				</p>
				<div className="flex min-w-0 flex-col gap-1.5">
					<Label className="text-xs">Admin API key legacy</Label>
					<Input
						type="password"
						autoComplete="off"
						aria-label="Admin API key legacy KukerKey"
						placeholder={
							configured
								? "Sudah terisi, isi untuk mengganti"
								: "Tempel Admin API key legacy"
						}
						value={adminApiKey}
						onChange={(e) => setAdminApiKey(e.target.value)}
					/>
				</div>
				<div className="flex flex-wrap gap-2">
					<Button
						variant="outline"
						disabled={adminConfigSave.isPending}
						onClick={() =>
							adminConfigSave.mutate({
								adminApiKey: adminApiKey || undefined,
							})
						}
					>
						Simpan kunci legacy
					</Button>
					<Button
						variant="ghost"
						disabled={adminConfigDelete.isPending || !configured}
						onClick={() => adminConfigDelete.mutate()}
					>
						Hapus kunci legacy
					</Button>
				</div>
				{msg ? <p className="text-sm text-muted-foreground">{msg}</p> : null}
			</CardContent>
		</Card>
	);
}

function Ringkasan({ data }: { data: Dashboard }) {
	const series = data.analytics?.series ?? [];
	const today = series.at(-1);
	const last7 = series.slice(-7);
	const models = data.models ?? [];
	const lastPayment = data.payments?.items[0];
	const totals = data.analytics?.totals;
	const errorRate = totals?.requests
		? (totals.errors / totals.requests) * 100
		: 0;
	return (
		<div className="flex flex-col gap-4">
			<PartError message={data.errors.analytics} />
			<div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
				<StatCard
					icon={Users}
					label="Total pengguna"
					value={fmtNum(data.users?.length ?? 0)}
				/>
				<StatCard
					icon={Activity}
					label="Request hari ini"
					value={fmtNum(today?.requests ?? 0)}
					hint={today ? fmtDate(today.bucket) : undefined}
				/>
				<StatCard
					icon={Activity}
					label="Request 7 hari"
					value={fmtNum(last7.reduce((sum, row) => sum + row.requests, 0))}
				/>
				<StatCard
					icon={CircleDollarSign}
					label="Pendapatan tercatat"
					value={fmtIdr(data.analytics?.totals.revenueIdr ?? 0)}
					hint={`Modal ${fmtIdr(data.analytics?.totals.upstreamCostIdr ?? 0)}`}
				/>
				<StatCard
					icon={TriangleAlert}
					label="Error rate"
					value={`${errorRate.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`}
					hint={`${fmtNum(data.analytics?.totals.errors ?? 0)} error dari ${fmtNum(data.analytics?.totals.requests ?? 0)} request`}
				/>
				<StatCard
					icon={Wallet}
					label="Total saldo pengguna"
					value={fmtIdr(data.analytics?.totals.balanceIdr ?? 0)}
				/>
				<StatCard
					icon={Activity}
					label="Playground"
					value={fmtNum(data.analytics?.totals.playgroundRequests ?? 0)}
					hint={`biaya ${fmtIdr(data.analytics?.totals.playgroundCostIdr ?? 0)}`}
				/>
				<StatCard
					icon={CircleDollarSign}
					label="Margin tercatat"
					value={fmtIdr(
						(data.analytics?.totals.revenueIdr ?? 0) -
							(data.analytics?.totals.upstreamCostIdr ?? 0),
					)}
				/>
			</div>
			<KukerKeyTrafficChart series={series} days={14} />
			<div className="grid gap-4 xl:grid-cols-2">
				<Card>
					<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
						<CardTitle>Model aktif</CardTitle>
						<CardDescription>
							{fmtNum(models.filter((m) => m.isFree).length)} gratis,{" "}
							{fmtNum(models.filter((m) => m.uncensored).length)} uncensored,{" "}
							{fmtNum(models.filter((m) => m.zdr).length)} berlabel ZDR.
						</CardDescription>
					</CardHeader>
					<CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
						<p className="text-3xl font-semibold">{fmtNum(models.length)}</p>
					</CardContent>
				</Card>
				<Card>
					<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
						<CardTitle>Pembayaran terakhir</CardTitle>
					</CardHeader>
					<CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
						{lastPayment ? (
							<div className="flex flex-wrap items-center justify-between gap-3">
								<div className="min-w-0">
									<p className="truncate text-sm font-medium">
										{lastPayment.name || lastPayment.email || "-"}
									</p>
									<p className="text-xs text-muted-foreground">
										{fmtDate(lastPayment.paidAt || lastPayment.createdAt)} ·{" "}
										{lastPayment.method || "-"}
									</p>
								</div>
								<div className="flex items-center gap-2">
									<span className="font-semibold">
										{fmtIdr(lastPayment.amountIdr)}
									</span>
									<Badge variant="secondary">{lastPayment.status}</Badge>
								</div>
							</div>
						) : (
							<p className="text-sm text-muted-foreground">
								Belum ada pembayaran.
							</p>
						)}
					</CardContent>
				</Card>
			</div>
		</div>
	);
}

function UserSection({ data }: { data: Dashboard }) {
	const usage = new Map((data.analytics?.users ?? []).map((u) => [u.id, u]));
	return (
		<div className="flex flex-col gap-4">
			<PartError message={data.errors.users} />
			<Card>
				<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
					<CardTitle>Pengguna terdaftar</CardTitle>
					<CardDescription>
						{fmtNum(data.users?.length ?? 0)} akun
						{isAdapter(data) ? " · adapter" : " · legacy, baca-saja"} · API key
						disembunyikan.
					</CardDescription>
				</CardHeader>
				<CardContent className="p-0 sm:p-0">
					<div className="overflow-x-auto">
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Nama</TableHead>
									<TableHead className="hidden md:table-cell">Email</TableHead>
									<TableHead className="text-right">Saldo</TableHead>
									<TableHead className="hidden sm:table-cell">Daftar</TableHead>
									<TableHead className="text-right">Request</TableHead>
									<TableHead className="hidden text-right lg:table-cell">
										Token
									</TableHead>
									<TableHead>Status</TableHead>
									{isAdapter(data) && <TableHead>Aksi</TableHead>}
								</TableRow>
							</TableHeader>
							<TableBody>
								{(data.users ?? []).map((user) => (
									<TableRow key={user.id}>
										<TableCell className="max-w-40 truncate font-medium">
											{user.name || "-"}
											<span className="block truncate text-xs font-normal text-muted-foreground md:hidden">
												{user.email}
											</span>
										</TableCell>
										<TableCell className="hidden max-w-56 truncate md:table-cell">
											{user.email}
										</TableCell>
										<TableCell className="text-right">
											{fmtIdr(user.balanceIdr)}
										</TableCell>
										<TableCell className="hidden whitespace-nowrap sm:table-cell">
											{fmtDate(user.createdAt)}
										</TableCell>
										<TableCell className="text-right">
											{fmtNum(usage.get(user.id)?.requests ?? 0)}
										</TableCell>
										<TableCell className="hidden text-right lg:table-cell">
											{fmtNum(usage.get(user.id)?.tokens ?? 0)}
										</TableCell>
										<TableCell>
											<Badge
												variant={user.disabled ? "destructive" : "secondary"}
											>
												{user.disabled ? "Nonaktif" : "Aktif"}
											</Badge>
										</TableCell>
										{isAdapter(data) && (
											<TableCell>
												<UserActions user={user} enabled={isAdapter(data)} />
											</TableCell>
										)}
									</TableRow>
								))}
							</TableBody>
						</Table>
					</div>
				</CardContent>
			</Card>
		</div>
	);
}

function ModelHargaSection({ data }: { data: Dashboard }) {
	const [query, setQuery] = useState("");
	const models = [...(data.models ?? [])]
		.sort((a, b) => a.inputPriceIdr - b.inputPriceIdr)
		.filter((model) => {
			const q = query.trim().toLowerCase();
			if (!q) return true;
			return (
				model.slug.toLowerCase().includes(q) ||
				model.providers.join(", ").toLowerCase().includes(q)
			);
		});
	return (
		<div className="flex flex-col gap-4">
			<PartError message={data.errors.models} />
			<Card>
				<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
					<CardTitle>Model &amp; Harga</CardTitle>
					<CardDescription>
						{fmtNum(models.length)} dari {fmtNum(data.models?.length ?? 0)}{" "}
						model · harga per 1M token, urut input termurah.
					</CardDescription>
					<Input
						className="mt-2 max-w-sm"
						placeholder="Cari model atau provider"
						value={query}
						onChange={(e) => setQuery(e.target.value)}
					/>
				</CardHeader>
				<CardContent className="p-0">
					<div className="overflow-x-auto">
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Model</TableHead>
									<TableHead className="hidden md:table-cell">
										Provider
									</TableHead>
									<TableHead className="hidden sm:table-cell">Label</TableHead>
									<TableHead className="hidden text-right lg:table-cell">
										Modal input / 1M
									</TableHead>
									<TableHead className="text-right">Jual input / 1M</TableHead>
									<TableHead className="hidden text-right sm:table-cell">
										Jual output / 1M
									</TableHead>
									{isAdapter(data) && <TableHead>Aksi</TableHead>}
								</TableRow>
							</TableHeader>
							<TableBody>
								{models.map((model) => (
									<TableRow key={model.slug}>
										<TableCell className="max-w-36 break-all font-medium sm:max-w-56">
											{model.slug}
											<span className="mt-1 flex flex-wrap gap-1 sm:hidden">
												{model.isFree && (
													<Badge variant="secondary">Gratis</Badge>
												)}
												{model.uncensored && (
													<Badge variant="secondary">Uncensored</Badge>
												)}
												{model.zdr && <Badge variant="outline">ZDR</Badge>}
											</span>
										</TableCell>
										<TableCell className="hidden max-w-44 break-words md:table-cell">
											{model.providers.join(", ") || "Provider tidak tercatat"}
										</TableCell>
										<TableCell className="hidden sm:table-cell">
											<span className="flex flex-wrap gap-1">
												<Badge variant={model.servable ? "default" : "outline"}>
													{!model.active
														? "Nonaktif"
														: model.servable
															? "Bisa dipakai"
															: "Modal belum diketahui"}
												</Badge>
												{model.isFree && (
													<Badge variant="secondary">Gratis</Badge>
												)}
												{model.uncensored && (
													<Badge variant="secondary">Uncensored</Badge>
												)}
												{model.zdr && <Badge variant="outline">ZDR</Badge>}
											</span>
										</TableCell>
										<TableCell className="hidden whitespace-nowrap text-right lg:table-cell">
											{model.costInputIdr != null
												? fmtIdr(model.costInputIdr)
												: "Belum diketahui"}
										</TableCell>
										<TableCell className="whitespace-nowrap text-right">
											{fmtIdr(model.inputPriceIdr)}
											{model.markupPercent != null && (
												<span className="block text-xs font-normal text-muted-foreground">
													markup {model.markupPercent}%
												</span>
											)}
										</TableCell>
										<TableCell className="whitespace-nowrap text-right">
											{fmtIdr(model.outputPriceIdr)}
										</TableCell>
										{isAdapter(data) && (
											<TableCell>
												<ModelActions model={model} enabled={isAdapter(data)} />
											</TableCell>
										)}
									</TableRow>
								))}
							</TableBody>
						</Table>
					</div>
					{models.length === 0 && (
						<p className="p-4 text-sm text-muted-foreground">
							Tidak ada model cocok.
						</p>
					)}
				</CardContent>
			</Card>
		</div>
	);
}

function PembayaranSection({ data }: { data: Dashboard }) {
	return (
		<div className="flex flex-col gap-4">
			<PartError message={data.errors.payments} />
			<Card>
				<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
					<CardTitle>Pembayaran terbaru</CardTitle>
					<CardDescription>
						{fmtNum(data.payments?.total ?? 0)} pembayaran.
					</CardDescription>
				</CardHeader>
				<CardContent className="p-0">
					<div className="overflow-x-auto">
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Pelanggan</TableHead>
									<TableHead className="hidden sm:table-cell">
										Tanggal
									</TableHead>
									<TableHead className="hidden md:table-cell">Metode</TableHead>
									<TableHead className="text-right">Jumlah</TableHead>
									<TableHead>Status</TableHead>
									{isAdapter(data) && <TableHead>Aksi</TableHead>}
								</TableRow>
							</TableHeader>
							<TableBody>
								{(data.payments?.items ?? []).map((payment) => (
									<TableRow key={payment.orderId || payment.createdAt}>
										<TableCell className="max-w-44 truncate font-medium">
											{payment.name || payment.email || "-"}
											{payment.packageName && (
												<span className="block truncate text-xs font-normal text-muted-foreground">
													{payment.packageName}
												</span>
											)}
										</TableCell>
										<TableCell className="hidden whitespace-nowrap sm:table-cell">
											{fmtDate(payment.paidAt || payment.createdAt)}
										</TableCell>
										<TableCell className="hidden md:table-cell">
											{payment.method || "-"}
										</TableCell>
										<TableCell className="whitespace-nowrap text-right font-medium">
											{fmtIdr(payment.amountIdr)}
										</TableCell>
										<TableCell>
											<Badge variant="secondary">{payment.status}</Badge>
										</TableCell>
										{isAdapter(data) && (
											<TableCell>
												<PaymentActions
													payment={payment}
													enabled={isAdapter(data)}
												/>
											</TableCell>
										)}
									</TableRow>
								))}
							</TableBody>
						</Table>
					</div>
					{(data.payments?.items.length ?? 0) === 0 && (
						<p className="p-4 text-sm text-muted-foreground">
							Belum ada pembayaran.
						</p>
					)}
				</CardContent>
			</Card>
		</div>
	);
}

type TopTab = "pendapatan" | "token" | "request";

function TopList({
	title,
	rows,
}: {
	title: string;
	rows: Array<{
		key: string;
		label: string;
		sub?: string;
		revenueIdr: number;
		upstreamCostIdr: number;
		requests: number;
		tokens: number;
	}>;
}) {
	const [tab, setTab] = useState<TopTab>("pendapatan");
	const value = (r: (typeof rows)[number]) =>
		tab === "pendapatan"
			? r.revenueIdr
			: tab === "token"
				? r.tokens
				: r.requests;
	const sorted = [...rows].sort((a, b) => value(b) - value(a)).slice(0, 8);
	const max = Math.max(0, ...sorted.map(value));
	return (
		<Card>
			<CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 p-4 pb-3 sm:p-6 sm:pb-4">
				<CardTitle>{title}</CardTitle>
				<div className="flex rounded-md border p-0.5">
					{(["pendapatan", "token", "request"] as TopTab[]).map((t) => (
						<button
							key={t}
							type="button"
							onClick={() => setTab(t)}
							className={`rounded px-2.5 py-1 text-xs capitalize ${tab === t ? "bg-muted font-medium" : "text-muted-foreground"}`}
						>
							{t}
						</button>
					))}
				</div>
			</CardHeader>
			<CardContent className="p-0">
				<div className="flex flex-col divide-y">
					{sorted.map((row, i) => {
						const marginPct =
							row.revenueIdr > 0
								? ((row.revenueIdr - row.upstreamCostIdr) / row.revenueIdr) *
									100
								: null;
						return (
							<div key={row.key} className="flex min-w-0 gap-3 p-4">
								<span className="w-5 shrink-0 text-center text-sm text-muted-foreground">
									{i + 1}
								</span>
								<div className="min-w-0 flex-1">
									<div className="flex min-w-0 items-baseline justify-between gap-3">
										<p
											className="min-w-0 truncate font-medium"
											title={row.label}
										>
											{row.label}
											{row.sub ? (
												<span className="font-normal text-muted-foreground">
													{" "}
													· {row.sub}
												</span>
											) : null}
										</p>
										<p className="shrink-0 font-medium">
											{tab === "pendapatan"
												? fmtIdrPrecise(row.revenueIdr)
												: fmtNum(value(row))}
										</p>
									</div>
									<div className="mt-2 flex items-center gap-3">
										<span className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-muted">
											<span
												className="block h-full rounded-full bg-blue-500"
												style={{
													width: `${max > 0 ? Math.max(1, (value(row) / max) * 100) : 0}%`,
												}}
											/>
										</span>
										<span className="shrink-0 text-xs text-muted-foreground">
											{fmtNum(row.requests)} req · {fmtNum(row.tokens)} tok
										</span>
										{marginPct != null && (
											<span
												className={`shrink-0 text-xs font-medium ${marginPct >= 0 ? "text-emerald-500" : "text-red-500"}`}
											>
												{marginPct >= 0 ? "+" : ""}
												{marginPct.toLocaleString("id-ID", {
													maximumFractionDigits: 0,
												})}
												%
											</span>
										)}
									</div>
								</div>
							</div>
						);
					})}
					{sorted.length === 0 && (
						<p className="p-4 text-sm text-muted-foreground">Belum ada data.</p>
					)}
				</div>
			</CardContent>
		</Card>
	);
}

function UsageSection({ data }: { data: Dashboard }) {
	const series = (data.analytics?.series ?? []).slice(-14);
	const revenue = series.reduce((sum, row) => sum + row.revenueIdr, 0);
	const cost = series.reduce((sum, row) => sum + row.upstreamCostIdr, 0);
	return (
		<div className="flex flex-col gap-4">
			<PartError message={data.errors.analytics} />
			<div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
				<StatCard
					label="Request 14 hari"
					value={fmtNum(series.reduce((sum, row) => sum + row.requests, 0))}
				/>
				<StatCard label="Pendapatan 14 hari" value={fmtIdr(revenue)} />
				<StatCard label="Modal 14 hari" value={fmtIdr(cost)} />
				<StatCard label="Margin 14 hari" value={fmtIdr(revenue - cost)} />
			</div>
			<KukerKeyTrafficChart series={series} days={14} showMoney />
			<TopList
				title="Model teratas"
				rows={(data.analytics?.models ?? []).map((m) => ({
					key: m.slug,
					label: m.slug,
					revenueIdr: m.revenueIdr,
					upstreamCostIdr: m.upstreamCostIdr,
					requests: m.requests,
					tokens: m.tokens,
				}))}
			/>
			<TopList
				title="Pengguna teratas (belanja)"
				rows={(data.analytics?.users ?? []).map((u) => ({
					key: u.id,
					label: u.email,
					sub: u.name,
					revenueIdr: u.revenueIdr,
					upstreamCostIdr: u.upstreamCostIdr,
					requests: u.requests,
					tokens: u.tokens,
				}))}
			/>
		</div>
	);
}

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
				"Payment provider",
				Wallet,
				{ section: "pengaturan-sistem", tab: "payment" },
				section === "pengaturan-sistem" && tab === "payment",
			),
			item(
				"Kunci Admin API",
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
				"Integrations",
				Plug,
				{ section: "integrasi" },
				section === "integrasi",
			),
		];
	}
	return null;
}

export function ShowKukerKey({
	section = "ringkasan",
	tab,
}: {
	section?: KukerKeySection;
	tab?: string;
}) {
	const { data, isLoading, error } = api.kukerkey.dashboard.useQuery();
	useEffect(() => {
		document.title = `KukerKey · ${kukerKeySectionLabel(section)} · KukerNet`;
	}, [section]);
	if (isLoading)
		return <p className="text-sm text-muted-foreground">Memuat KukerKey...</p>;
	if (error || !data)
		return (
			<p className="text-sm text-destructive">KukerKey belum bisa dimuat.</p>
		);
	return (
		<div className="flex min-w-0 flex-col gap-5 sm:gap-6">
			<header className="flex flex-wrap items-start justify-between gap-4">
				<div>
					<div className="flex flex-wrap items-center gap-2">
						<KeyRound className="size-6 shrink-0" />
						<h1 className="min-w-0 text-[22px] leading-tight font-semibold sm:text-2xl">
							KukerKey · {kukerKeySectionLabel(section)}
						</h1>
						{data.configured && (
							<Badge variant="secondary" className="shrink-0 whitespace-nowrap">
								{data.source === "adapter"
									? "Adapter sendiri"
									: "Legacy SumoRouter, baca-saja"}
							</Badge>
						)}
					</div>
					{section === "pengaturan" && (
						<p className="mt-1 max-w-xl text-sm leading-5 text-muted-foreground">
							Tempel kunci Admin API di bawah.
						</p>
					)}
				</div>
			</header>

			{(() => {
				const tabs = kukerKeyTabBar(section, tab);
				return tabs ? <KukerTabs items={tabs} /> : null;
			})()}

			{section === "dokumentasi" ? (
				<DokumentasiSection />
			) : section === "integrasi" ? (
				<IntegrasiSection />
			) : section === "playground" ? (
				<PlaygroundSection data={data} />
			) : section === "kuota-gratis" ? (
				<FreeQuotaSection data={data} />
			) : section === "monitor" ? (
				<MonitorSection data={data} />
			) : section === "pengaturan" ? (
				<div className="grid gap-4 lg:grid-cols-2">
					<AdapterConfigCard data={data} />
					<AdminConfigCard data={data} />
					<ConnectionsCard data={data} />
				</div>
			) : !data.configured ? (
				<div className="grid gap-4 xl:grid-cols-2">
					<Card>
						<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
							<CardTitle>Belum dikonfigurasi</CardTitle>
							<CardDescription className="leading-5">
								Tempel Admin API key. Tersimpan terenkripsi, tidak dikirim ke
								browser.
							</CardDescription>
						</CardHeader>
						<CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
							<Button asChild>
								<a href="/dashboard/kukerkey?section=pengaturan">
									Tempel Admin API key
								</a>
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
				isAdapter(data) ? (
					<AdapterSettingsSection
						data={data}
						tab={isKukerKeyPengaturanTab(tab) ? tab : "umum"}
					/>
				) : (
					<PengaturanSistemSection
						data={data}
						tab={isKukerKeyPengaturanTab(tab) ? tab : "umum"}
					/>
				)
			) : (
				<UsageSection data={data} />
			)}
		</div>
	);
}
