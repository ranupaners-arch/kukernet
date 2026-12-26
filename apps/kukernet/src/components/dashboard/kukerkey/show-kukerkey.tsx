import type { inferRouterOutputs } from "@trpc/server";
import { KeyRound } from "lucide-react";
import { useEffect, useState } from "react";
import type { AppRouter } from "@/server/api/root";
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
	type KukerKeySection,
	kukerKeySectionLabel,
} from "~/lib/kuker-sections";
import { api } from "~/utils/api";
import { KukerKeyTrafficChart } from "./kuker-charts";
import { DokumentasiSection, IntegrasiSection } from "./kukerkey-docs";
import {
	fmtDate,
	fmtIdr,
	fmtNum,
	MarketingSection,
	NotConnected,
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
					Status konfigurasi server. Nilai rahasia tidak pernah ditampilkan.
				</CardDescription>
			</CardHeader>
			<CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
				<StatusRow
					label="Admin API KukerKey"
					ready={data.connections.adminApiConfigured}
				/>
				<Separator />
				<StatusRow
					label="Adapter KukerKey"
					ready={data.connections.adapterConfigured}
				/>
				<Separator />
				<StatusRow label="AxonHub" ready={data.connections.axonhubConfigured} />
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
			setMsg("Konfigurasi Admin API tersimpan terenkripsi.");
		},
		onError: (e) => setMsg(e.message),
	});
	const adminConfigDelete = api.kukerkey.adminConfigDelete.useMutation({
		onSuccess: () => {
			invalidate();
			setMsg("Konfigurasi Admin API dihapus.");
		},
		onError: (e) => setMsg(e.message),
	});
	const configured = data.connections.adminApiConfigured;
	return (
		<Card>
			<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
				<CardTitle>Konfigurasi Admin API KukerKey</CardTitle>
				<CardDescription className="leading-5">
					Kunci disimpan terenkripsi di database server dan tidak pernah
					ditampilkan lagi. Kosongkan kolom untuk mempertahankan nilai lama.
				</CardDescription>
			</CardHeader>
			<CardContent className="flex flex-col gap-3 p-4 pt-0 sm:p-6 sm:pt-0">
				<p className="text-sm text-muted-foreground">
					Status:{" "}
					{configured
						? `terisi (${data.connections.adminApiKeyMasked ?? "••••"})`
						: "belum diisi"}{" "}
					· host {data.connections.adminApiBaseUrlHost} · sumber:{" "}
					{data.connections.adminApiSource === "database"
						? "form ini"
						: data.connections.adminApiSource === "env"
							? "pengaturan server"
							: "belum ada"}
				</p>
				<div className="flex min-w-0 flex-col gap-1.5">
					<Label className="text-xs">Admin API key KukerKey</Label>
					<Input
						type="password"
						autoComplete="off"
						aria-label="Admin API key KukerKey"
						placeholder={
							configured
								? "Sudah terisi, isi untuk mengganti"
								: "Tempel Admin API key"
						}
						value={adminApiKey}
						onChange={(e) => setAdminApiKey(e.target.value)}
					/>
				</div>
				<div className="flex flex-wrap gap-2">
					<Button
						disabled={adminConfigSave.isPending}
						onClick={() =>
							adminConfigSave.mutate({
								adminApiKey: adminApiKey || undefined,
							})
						}
					>
						Simpan konfigurasi
					</Button>
					<AlertDialog>
						<AlertDialogTrigger asChild>
							<Button
								variant="outline"
								disabled={adminConfigDelete.isPending || !configured}
							>
								Hapus konfigurasi
							</Button>
						</AlertDialogTrigger>
						<AlertDialogContent>
							<AlertDialogHeader>
								<AlertDialogTitle>Hapus kunci Admin API?</AlertDialogTitle>
								<AlertDialogDescription>
									Kunci yang tersimpan tidak bisa dilihat lagi nilainya. Setelah
									dihapus, data KukerKey berhenti tampil sampai kunci ditempel
									ulang.
								</AlertDialogDescription>
							</AlertDialogHeader>
							<AlertDialogFooter>
								<AlertDialogCancel>Batal</AlertDialogCancel>
								<AlertDialogAction onClick={() => adminConfigDelete.mutate()}>
									Hapus konfigurasi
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

function Ringkasan({ data }: { data: Dashboard }) {
	const series = data.analytics?.series ?? [];
	const today = series.at(-1);
	const last7 = series.slice(-7);
	const models = data.models ?? [];
	const lastPayment = data.payments?.items[0];
	return (
		<div className="flex flex-col gap-4">
			<PartError message={data.errors.analytics} />
			<div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
				<StatCard
					label="Total pengguna"
					value={fmtNum(data.users?.length ?? 0)}
					hint="akun terdaftar"
				/>
				<StatCard
					label="Request hari ini"
					value={fmtNum(today?.requests ?? 0)}
					hint={today ? fmtDate(today.bucket) : undefined}
				/>
				<StatCard
					label="Request 7 hari"
					value={fmtNum(last7.reduce((sum, row) => sum + row.requests, 0))}
				/>
				<StatCard
					label="Pendapatan total tercatat"
					value={fmtIdr(data.analytics?.totals.revenueIdr ?? 0)}
					hint={`Modal ${fmtIdr(data.analytics?.totals.upstreamCostIdr ?? 0)}`}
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
						<p className="mt-1 text-sm text-muted-foreground">
							model tampil di katalog pelanggan.
						</p>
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
								Belum ada pembayaran tercatat.
							</p>
						)}
					</CardContent>
				</Card>
			</div>
			<Card>
				<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
					<CardTitle>Paket masih dikelola di SumoRouter</CardTitle>
					<CardDescription className="leading-5">
						Paket token dan Kuota Gratis Harian belum dipindah ke KukerNet, jadi
						pengelolaannya tetap di dashboard SumoRouter.
					</CardDescription>
				</CardHeader>
			</Card>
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
						{fmtNum(data.users?.length ?? 0)} akun. API key tidak ditampilkan.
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
						model. Harga jual per 1M token yang dilihat pelanggan, urut dari
						input termurah.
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
									<TableHead className="text-right">Input / 1M</TableHead>
									<TableHead className="text-right">Output / 1M</TableHead>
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
													{model.servable
														? "Bisa dipakai"
														: "Tidak bisa dipakai"}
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
										<TableCell className="whitespace-nowrap text-right">
											{fmtIdr(model.inputPriceIdr)}
										</TableCell>
										<TableCell className="whitespace-nowrap text-right">
											{fmtIdr(model.outputPriceIdr)}
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					</div>
					{models.length === 0 && (
						<p className="p-4 text-sm text-muted-foreground">
							Tidak ada model yang cocok dengan pencarian.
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
						Total {fmtNum(data.payments?.total ?? 0)} pembayaran tercatat.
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
									</TableRow>
								))}
							</TableBody>
						</Table>
					</div>
					{(data.payments?.items.length ?? 0) === 0 && (
						<p className="p-4 text-sm text-muted-foreground">
							Belum ada pembayaran tercatat.
						</p>
					)}
				</CardContent>
			</Card>
		</div>
	);
}

function UsageSection({ data }: { data: Dashboard }) {
	const series = (data.analytics?.series ?? []).slice(-14);
	const revenue = series.reduce((sum, row) => sum + row.revenueIdr, 0);
	const cost = series.reduce((sum, row) => sum + row.upstreamCostIdr, 0);
	const topModels = [...(data.analytics?.models ?? [])]
		.sort((a, b) => b.requests - a.requests)
		.slice(0, 8);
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
			<Card>
				<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
					<CardTitle>Model teratas</CardTitle>
					<CardDescription>
						Berdasarkan jumlah request tercatat.
					</CardDescription>
				</CardHeader>
				<CardContent className="p-0">
					<div className="overflow-x-auto">
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Model</TableHead>
									<TableHead className="text-right">Request</TableHead>
									<TableHead className="hidden text-right sm:table-cell">
										Token
									</TableHead>
									<TableHead className="text-right">Margin</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{topModels.map((model) => (
									<TableRow key={model.slug}>
										<TableCell className="max-w-36 break-all font-medium sm:max-w-56">
											{model.slug}
										</TableCell>
										<TableCell className="text-right">
											{fmtNum(model.requests)}
										</TableCell>
										<TableCell className="hidden text-right sm:table-cell">
											{fmtNum(model.tokens)}
										</TableCell>
										<TableCell className="whitespace-nowrap text-right">
											{fmtIdr(model.revenueIdr - model.upstreamCostIdr)}
										</TableCell>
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

export function ShowKukerKey({
	section = "ringkasan",
}: {
	section?: KukerKeySection;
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
					<div className="flex items-center gap-2">
						<KeyRound className="size-6" />
						<h1 className="text-[22px] leading-tight font-semibold sm:text-2xl">
							KukerKey · {kukerKeySectionLabel(section)}
						</h1>
						{data.configured && <Badge variant="secondary">Data asli</Badge>}
					</div>
					<p className="mt-1 max-w-xl text-sm leading-5 text-muted-foreground">
						{section === "pengaturan"
							? "Tempel kunci Admin API KukerKey di form di bawah supaya data asli tampil di KukerNet."
							: data.configured
								? "Data read-only dari Admin API KukerKey. Perubahan tetap dilakukan di dashboard SumoRouter."
								: "Belum ada data yang ditampilkan."}
					</p>
				</div>
			</header>

			{section === "dokumentasi" ? (
				<DokumentasiSection />
			) : section === "integrasi" ? (
				<IntegrasiSection />
			) : section === "playground" ? (
				<NotConnected
					title="Playground"
					reason="Playground butuh key pelanggan dan jalur chat dari KukerNet, keputusan keamanan tersendiri yang belum diambil."
				/>
			) : section === "kuota-gratis" ? (
				<NotConnected
					title="Kuota Token Gratis"
					reason="Admin API belum punya endpoint kuota gratis dan kode redeem, diprobe 26 Desember 2026 hasilnya 404."
				/>
			) : section === "monitor" ? (
				<NotConnected
					title="Monitor Model"
					reason="Admin API belum punya endpoint kesehatan model, diprobe 26 Desember 2026 hasilnya 404."
				/>
			) : section === "pengaturan" ? (
				<div className="grid gap-4 lg:grid-cols-[380px_1fr]">
					<AdminConfigCard data={data} />
					<ConnectionsCard data={data} />
				</div>
			) : !data.configured ? (
				<div className="grid gap-4 xl:grid-cols-2">
					<Card>
						<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
							<CardTitle>Belum dikonfigurasi</CardTitle>
							<CardDescription className="leading-5">
								Tempel Admin API key KukerKey untuk menampilkan data asli di
								halaman ini. Kuncinya disimpan terenkripsi di server dan tidak
								pernah dikirim ke browser.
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
				<MarketingSection data={data} />
			) : section === "system-logs" ? (
				<SystemLogsSection data={data} />
			) : section === "pengaturan-sistem" ? (
				<PengaturanSistemSection data={data} />
			) : (
				<UsageSection data={data} />
			)}
		</div>
	);
}
