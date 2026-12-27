import type { inferRouterOutputs } from "@trpc/server";
import {
	Activity,
	CircleDollarSign,
	TriangleAlert,
	Users,
	Wallet,
} from "lucide-react";
import { useState } from "react";
import type { AppRouter } from "@/server/api/root";
import {
	KukerEmpty,
	KukerPagination,
	KukerSearch,
	KukerStatusBadge,
	paginate,
} from "~/components/dashboard/kuker-shared-ui";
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
	fmtDate,
	fmtDateOnly,
	fmtIdr,
	fmtIdrPrecise,
	fmtNum,
} from "~/lib/kuker-format";
import { api } from "~/utils/api";
import { KukerKeyTrafficChart } from "./kuker-charts";
import {
	isAdapter,
	ModelActiveSwitch,
	ModelEditButton,
	ModelToolbar,
	PaymentActions,
	UserActions,
} from "./kukerkey-actions";
import { PartError, StatCard } from "./kukerkey-extra";

type Dashboard = inferRouterOutputs<AppRouter>["kukerkey"]["dashboard"];

function StatusRow({ label, ready }: { label: string; ready: boolean }) {
	return (
		<div className="flex items-center justify-between gap-3 py-3">
			<span className="min-w-0 text-sm leading-snug">{label}</span>
			<Badge
				className="h-auto min-h-5 shrink-0 px-2 py-0.5 whitespace-nowrap"
				variant={ready ? "green" : "yellow"}
			>
				{ready ? "Tersambung" : "Belum diset"}
			</Badge>
		</div>
	);
}

export function ConnectionsCard({ data }: { data: Dashboard }) {
	return (
		<Card>
			<CardHeader>
				<CardTitle>Sambungan</CardTitle>
			</CardHeader>
			<CardContent>
				<StatusRow
					label="Adapter KukerKey"
					ready={data.connections.adapterConfigured}
				/>
				<Separator />
				<StatusRow label="AxonHub" ready={data.connections.axonhubConfigured} />
				<Separator />
				<StatusRow
					label="QRIS Sumopod"
					ready={data.connections.sumopodQrisConfigured}
				/>
			</CardContent>
		</Card>
	);
}

export function AdapterConfigCard({ data }: { data: Dashboard }) {
	const utils = api.useUtils();
	const [msg, setMsg] = useState("");
	const [removeOpen, setRemoveOpen] = useState(false);
	const invalidate = () => {
		utils.kukerkey.dashboard.invalidate();
		utils.kukerkey.summary.invalidate();
	};
	const save = api.kukerkey.adapterConfigSave.useMutation({
		onSuccess: () => {
			invalidate();
			setMsg("Tersimpan.");
		},
		onError: (e) => setMsg(e.message),
	});
	const remove = api.kukerkey.adapterConfigDelete.useMutation({
		onSuccess: () => {
			invalidate();
			setRemoveOpen(false);
			setMsg("Koneksi dihapus.");
		},
		onError: (e) => setMsg(e.message),
	});
	const configured = data.connections.adapterConfigured;
	return (
		<Card>
			<CardHeader>
				<CardTitle>Koneksi</CardTitle>
				<CardDescription className="leading-5">
					Kosongkan kolom untuk mempertahankan nilai lama.
				</CardDescription>
			</CardHeader>
			<CardContent>
				<form
					className="flex flex-col gap-3"
					onSubmit={(e) => {
						e.preventDefault();
						const form = new FormData(e.currentTarget);
						save.mutate(
							{
								adapterUrl: String(form.get("adapterUrl") ?? "") || undefined,
								adapterToken:
									String(form.get("adapterToken") ?? "") || undefined,
							},
							{ onSuccess: () => e.currentTarget.reset() },
						);
					}}
				>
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
						<Label htmlFor="adapter-url">URL adapter</Label>
						<Input
							id="adapter-url"
							name="adapterUrl"
							type="url"
							autoComplete="off"
							aria-label="URL KukerKey"
							placeholder={
								data.connections.adapterUrlHost
									? `Sudah terisi (${data.connections.adapterUrlHost}), isi untuk mengganti`
									: "https://api.contoh.dev"
							}
						/>
					</div>
					<div className="flex min-w-0 flex-col gap-1.5">
						<Label htmlFor="adapter-token">Token admin</Label>
						<Input
							id="adapter-token"
							name="adapterToken"
							type="password"
							enablePasswordGenerator={false}
							autoComplete="off"
							aria-label="Token admin KukerKey"
							placeholder={
								configured
									? "Sudah terisi, isi untuk mengganti"
									: "Tempel token admin"
							}
						/>
					</div>
					<div className="flex flex-wrap gap-2">
						<Button type="submit" disabled={save.isPending}>
							Simpan
						</Button>
						<AlertDialog
							open={removeOpen}
							onOpenChange={(open) => {
								if (!remove.isPending) setRemoveOpen(open);
							}}
						>
							<AlertDialogTrigger asChild>
								<Button
									variant="outline"
									disabled={remove.isPending || !configured}
								>
									Hapus
								</Button>
							</AlertDialogTrigger>
							<AlertDialogContent>
								<AlertDialogHeader>
									<AlertDialogTitle>Hapus koneksi?</AlertDialogTitle>
									<AlertDialogDescription>
										Koneksi dihapus dari panel. Data pelanggan, saldo, dan model
										di adapter tidak dihapus.
									</AlertDialogDescription>
								</AlertDialogHeader>
								<AlertDialogFooter>
									<AlertDialogCancel disabled={remove.isPending}>
										Batal
									</AlertDialogCancel>
									<AlertDialogAction
										variant="destructive"
										disabled={remove.isPending}
										onClick={(e) => {
											e.preventDefault();
											remove.mutate();
										}}
									>
										Hapus
									</AlertDialogAction>
								</AlertDialogFooter>
							</AlertDialogContent>
						</AlertDialog>
					</div>
					{msg ? <p className="text-sm text-muted-foreground">{msg}</p> : null}
				</form>
			</CardContent>
		</Card>
	);
}

export function Ringkasan({ data }: { data: Dashboard }) {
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
					hint={today ? fmtDateOnly(today.bucket) : undefined}
				/>
				<StatCard
					icon={Activity}
					label="Request 7 hari"
					value={fmtNum(last7.reduce((sum, row) => sum + row.requests, 0))}
				/>
				<StatCard
					icon={CircleDollarSign}
					label="Pendapatan tercatat"
					value={fmtIdrPrecise(data.analytics?.totals.revenueIdr ?? 0)}
					hint={`Modal ${fmtIdrPrecise(data.analytics?.totals.upstreamCostIdr ?? 0)}`}
				/>
				<StatCard
					icon={TriangleAlert}
					label="Tingkat error"
					value={`${errorRate.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`}
					hint={`${fmtNum(data.analytics?.totals.errors ?? 0)} error dari ${fmtNum(data.analytics?.totals.requests ?? 0)} request pelanggan (playground tidak dihitung)`}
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
					hint={`biaya ${fmtIdrPrecise(data.analytics?.totals.playgroundCostIdr ?? 0)}`}
				/>
				<StatCard
					icon={CircleDollarSign}
					label="Margin tercatat"
					value={fmtIdrPrecise(
						(data.analytics?.totals.revenueIdr ?? 0) -
							(data.analytics?.totals.upstreamCostIdr ?? 0),
					)}
				/>
			</div>
			<KukerKeyTrafficChart series={series} days={14} />
			<div className="grid gap-4 xl:grid-cols-2">
				<Card>
					<CardHeader>
						<CardTitle>Model aktif</CardTitle>
					</CardHeader>
					<CardContent>
						<p className="text-3xl font-semibold tracking-tight tabular-nums">
							{fmtNum(models.filter((m) => m.active).length)}
						</p>
						<p className="mt-1 text-sm text-muted-foreground">
							dari {fmtNum(models.length)} model di katalog
						</p>
					</CardContent>
				</Card>
				<Card>
					<CardHeader>
						<CardTitle>Pembayaran terakhir</CardTitle>
					</CardHeader>
					<CardContent>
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
									<KukerStatusBadge status={lastPayment.status} />
									{lastPayment.environment === "sandbox" ? (
										<Badge
											variant="yellow"
											className="h-auto min-h-5 px-2 py-0.5"
										>
											Sandbox (uji)
										</Badge>
									) : null}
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

export function UserSection({ data }: { data: Dashboard }) {
	const usage = new Map((data.analytics?.users ?? []).map((u) => [u.id, u]));
	const [query, setQuery] = useState("");
	const [statusFilter, setStatusFilter] = useState("semua");
	const [page, setPage] = useState(1);
	const filteredUsers = (data.users ?? []).filter((user) => {
		const q = query.trim().toLowerCase();
		const matchesQuery =
			!q || `${user.name} ${user.email}`.toLowerCase().includes(q);
		const matchesStatus =
			statusFilter === "semua" ||
			(statusFilter === "aktif" ? !user.disabled : user.disabled);
		return matchesQuery && matchesStatus;
	});
	const userPage = paginate(filteredUsers, page, 20);
	return (
		<div className="flex flex-col gap-4">
			<PartError message={data.errors.users} />
			<Card>
				<CardHeader>
					<CardTitle>
						Daftar pengguna ({fmtNum(filteredUsers.length)})
					</CardTitle>
					<div className="mt-2 flex flex-wrap gap-2">
						<KukerSearch
							value={query}
							onChange={(v) => {
								setQuery(v);
								setPage(1);
							}}
							placeholder="Cari nama atau email pengguna"
							label="Cari pengguna"
						/>
						<select
							aria-label="Filter status pengguna"
							className="h-11 rounded-lg border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 sm:h-10"
							value={statusFilter}
							onChange={(e) => {
								setStatusFilter(e.target.value);
								setPage(1);
							}}
						>
							<option value="semua">Semua status</option>
							<option value="aktif">Aktif</option>
							<option value="nonaktif">Nonaktif</option>
						</select>
					</div>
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
								{userPage.rows.map((user) => (
									<TableRow key={user.id}>
										<TableCell
											className="max-w-40 truncate font-medium"
											title={user.email}
										>
											{user.name || "-"}
											<span className="block truncate text-xs font-normal text-muted-foreground md:hidden">
												{user.email}
											</span>
										</TableCell>
										<TableCell
											className="hidden max-w-56 truncate md:table-cell"
											title={user.email}
										>
											{user.email}
										</TableCell>
										<TableCell className="text-right">
											{fmtIdrPrecise(user.balanceIdr)}
										</TableCell>
										<TableCell className="hidden whitespace-nowrap sm:table-cell">
											{fmtDateOnly(user.createdAt)}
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

function PriceLines({
	input,
	output,
	cache,
}: {
	input: number | null;
	output: number | null;
	cache: number | null;
}) {
	const line = (label: string, value: number | null) =>
		value == null || value === 0 ? null : (
			<span key={label} className="block whitespace-nowrap">
				<span className="text-xs text-muted-foreground">{label} </span>
				{fmtNum(Math.round(value))}
			</span>
		);
	const lines = [
		line("Masuk", input),
		line("Keluar", output),
		line("Cache", cache),
	].filter(Boolean);
	return lines.length ? (
		<>{lines}</>
	) : (
		<span className="text-muted-foreground">-</span>
	);
}

export function ModelHargaSection({ data }: { data: Dashboard }) {
	const [query, setQuery] = useState("");
	const [statusFilter, setStatusFilter] = useState("semua");
	const [page, setPage] = useState(1);
	const allModels = data.models ?? [];
	const models = [...allModels]
		.sort((a, b) => {
			if (a.active !== b.active) return a.active ? -1 : 1;
			const aPrice =
				a.inputPriceIdr > 0 ? a.inputPriceIdr : Number.POSITIVE_INFINITY;
			const bPrice =
				b.inputPriceIdr > 0 ? b.inputPriceIdr : Number.POSITIVE_INFINITY;
			return aPrice - bPrice;
		})
		.filter((model) => {
			if (statusFilter === "aktif" && !model.active) return false;
			if (statusFilter === "nonaktif" && model.active) return false;
			const q = query.trim().toLowerCase();
			if (!q) return true;
			return (
				model.slug.toLowerCase().includes(q) ||
				model.providers.join(", ").toLowerCase().includes(q)
			);
		});
	const adapter = isAdapter(data);
	const modelPage = paginate(models, page, 20);
	return (
		<div className="flex flex-col gap-4">
			<PartError message={data.errors.models} />
			<Card>
				<CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
					<div className="min-w-0">
						<CardTitle>
							Model ({fmtNum(models.length)} dari {fmtNum(allModels.length)})
						</CardTitle>
						<div className="mt-2 flex flex-wrap gap-2">
							<KukerSearch
								placeholder="Cari model atau provider"
								label="Cari model"
								value={query}
								onChange={(v) => {
									setQuery(v);
									setPage(1);
								}}
							/>
							<select
								aria-label="Filter status model"
								className="h-11 rounded-lg border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 sm:h-10"
								value={statusFilter}
								onChange={(e) => {
									setStatusFilter(e.target.value);
									setPage(1);
								}}
							>
								<option value="semua">Semua status</option>
								<option value="aktif">Aktif</option>
								<option value="nonaktif">Nonaktif</option>
							</select>
						</div>
					</div>
					<ModelToolbar models={allModels} enabled={adapter} />
				</CardHeader>
				<CardContent className="p-0">
					<div className="overflow-x-auto">
						<Table className="table-fixed sm:table-auto">
							<TableHeader>
								<TableRow>
									<TableHead className="w-[22%] px-1.5 sm:w-auto sm:p-4">
										Model
									</TableHead>
									<TableHead className="w-[18%] whitespace-nowrap px-1.5 text-right text-xs sm:w-auto sm:p-4 sm:text-sm">
										Modal/1M
									</TableHead>
									<TableHead className="w-[18%] whitespace-nowrap px-1.5 text-right text-xs sm:w-auto sm:p-4 sm:text-sm">
										Jual/1M
									</TableHead>
									<TableHead className="w-[13%] px-1.5 text-right text-xs sm:w-auto sm:p-4 sm:text-sm">
										Margin
									</TableHead>
									<TableHead className="w-[15%] px-1.5 text-xs sm:w-auto sm:p-4 sm:text-sm">
										Aktif
									</TableHead>
									{adapter && (
										<TableHead
											aria-label="Edit"
											className="w-[14%] px-1 sm:w-auto sm:p-4"
										/>
									)}
								</TableRow>
							</TableHeader>
							<TableBody>
								{modelPage.rows.map((model) => {
									const margin =
										model.costInputIdr != null && model.costInputIdr > 0
											? Math.round(
													(model.inputPriceIdr / model.costInputIdr - 1) * 100,
												)
											: null;
									return (
										<TableRow key={model.slug}>
											<TableCell className="max-w-[84px] whitespace-normal px-1.5 py-3 align-top sm:max-w-56 sm:p-4">
												<span
													className="block break-all font-medium"
													title={model.slug}
												>
													{model.slug}
												</span>
												<span className="mt-0.5 block break-words text-xs text-muted-foreground">
													{model.providers.join(", ") ||
														"Provider tidak tercatat"}
												</span>
												<span className="mt-1 flex flex-wrap gap-1">
													{model.isFree && (
														<Badge variant="secondary">Gratis</Badge>
													)}
													{model.uncensored && (
														<Badge variant="secondary">Uncensored</Badge>
													)}
													{model.zdr && <Badge variant="outline">ZDR</Badge>}
													{!model.active && (
														<Badge variant="outline">Nonaktif</Badge>
													)}
													{model.active && !model.servable && !model.isFree && (
														<Badge variant="outline">
															Modal belum diketahui
														</Badge>
													)}
												</span>
											</TableCell>
											<TableCell className="px-1.5 py-3 align-top text-right tabular-nums sm:p-4">
												<PriceLines
													input={model.costInputIdr}
													output={model.costOutputIdr}
													cache={model.costCacheIdr}
												/>
											</TableCell>
											<TableCell className="px-1.5 py-3 align-top text-right tabular-nums sm:p-4">
												<PriceLines
													input={model.inputPriceIdr}
													output={model.outputPriceIdr}
													cache={model.sellCacheIdr}
												/>
											</TableCell>
											<TableCell className="whitespace-nowrap px-1.5 py-3 align-top text-right tabular-nums sm:p-4">
												{model.isFree
													? "Gratis"
													: margin == null
														? "-"
														: `${margin > 0 ? "+" : ""}${margin}%`}
											</TableCell>
											<TableCell className="px-1.5 py-3 align-top sm:p-4">
												<ModelActiveSwitch model={model} enabled={adapter} />
											</TableCell>
											{adapter && (
												<TableCell className="px-1 py-3 align-top sm:p-4">
													<ModelEditButton model={model} enabled={adapter} />
												</TableCell>
											)}
										</TableRow>
									);
								})}
							</TableBody>
						</Table>
					</div>
					{models.length === 0 ? (
						<KukerEmpty text="Tidak ada model cocok dengan pencarian/filter." />
					) : null}
					<KukerPagination
						page={modelPage.page}
						total={models.length}
						pageSize={20}
						onPage={setPage}
					/>
				</CardContent>
			</Card>
		</div>
	);
}

export function PembayaranSection({ data }: { data: Dashboard }) {
	const [query, setQuery] = useState("");
	const [statusFilter, setStatusFilter] = useState("semua");
	const [page, setPage] = useState(1);
	const filteredPayments = (data.payments?.items ?? []).filter((payment) => {
		const q = query.trim().toLowerCase();
		const matchesQuery =
			!q ||
			`${payment.name} ${payment.email} ${payment.orderId} ${payment.packageName}`
				.toLowerCase()
				.includes(q);
		return (
			matchesQuery &&
			(statusFilter === "semua" || payment.status === statusFilter)
		);
	});
	const paymentPage = paginate(filteredPayments, page, 20);
	return (
		<div className="flex flex-col gap-4">
			<PartError message={data.errors.payments} />
			<Card>
				<CardHeader>
					<CardTitle>
						Daftar pembayaran ({fmtNum(filteredPayments.length)})
					</CardTitle>
					<div className="mt-2 flex flex-wrap gap-2">
						<KukerSearch
							value={query}
							onChange={(v) => {
								setQuery(v);
								setPage(1);
							}}
							placeholder="Cari pelanggan atau nomor pesanan"
							label="Cari pembayaran"
						/>
						<select
							aria-label="Filter status pembayaran"
							className="h-11 rounded-lg border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 sm:h-10"
							value={statusFilter}
							onChange={(e) => {
								setStatusFilter(e.target.value);
								setPage(1);
							}}
						>
							<option value="semua">Semua status</option>
							<option value="pending">Menunggu pembayaran</option>
							<option value="paid">Lunas</option>
							<option value="expired">Kedaluwarsa</option>
							<option value="failed">Gagal</option>
						</select>
					</div>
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
								{paymentPage.rows.map((payment) => (
									<TableRow key={payment.orderId || payment.createdAt}>
										<TableCell
											className="max-w-44 truncate font-medium"
											title={payment.email || payment.name}
										>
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
					{filteredPayments.length === 0 ? (
						<KukerEmpty
							text={
								query || statusFilter !== "semua"
									? "Tidak ada pembayaran cocok dengan pencarian/filter."
									: "Belum ada pembayaran."
							}
						/>
					) : null}
					<KukerPagination
						page={paymentPage.page}
						total={filteredPayments.length}
						pageSize={20}
						onPage={setPage}
					/>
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
			<CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
				<CardTitle>{title}</CardTitle>
				<div className="flex rounded-lg bg-muted p-1">
					{(["pendapatan", "token", "request"] as TopTab[]).map((t) => (
						<button
							key={t}
							type="button"
							onClick={() => setTab(t)}
							aria-pressed={tab === t}
							className={`min-h-11 rounded-md px-3 py-1.5 text-sm font-medium capitalize sm:min-h-9 ${tab === t ? "bg-background shadow-sm" : "text-muted-foreground"}`}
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
												className="block h-full rounded-full"
												style={{
													width: `${max > 0 ? Math.max(1, (value(row) / max) * 100) : 0}%`,
													backgroundColor: "hsl(var(--chart-1))",
												}}
											/>
										</span>
										<span className="shrink-0 text-xs text-muted-foreground">
											{fmtNum(row.requests)} request · {fmtNum(row.tokens)}{" "}
											token
										</span>
										{marginPct != null && (
											<span
												className={`shrink-0 text-xs font-medium ${marginPct < 0 ? "text-destructive" : ""}`}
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
					{sorted.length === 0 ? <KukerEmpty text="Belum ada data." /> : null}
				</div>
			</CardContent>
		</Card>
	);
}

export function UsageSection({ data }: { data: Dashboard }) {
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
				<StatCard label="Pendapatan 14 hari" value={fmtIdrPrecise(revenue)} />
				<StatCard label="Modal 14 hari" value={fmtIdrPrecise(cost)} />
				<StatCard
					label="Margin 14 hari"
					value={fmtIdrPrecise(revenue - cost)}
				/>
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
