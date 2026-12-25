import type { inferRouterOutputs } from "@trpc/server";
import { ArrowRight, KeyRound } from "lucide-react";
import { useState } from "react";
import type { AppRouter } from "@/server/api/root";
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
	KUKERKEY_SECTIONS,
	type KukerKeySection,
	kukerKeySectionLabel,
} from "~/lib/kuker-sections";
import { cn } from "~/lib/utils";
import { api } from "~/utils/api";

type Dashboard = inferRouterOutputs<AppRouter>["kukerkey"]["dashboard"];

const fmtNum = (value: number) =>
	new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(value);
const fmtIdr = (value: number) =>
	`Rp${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(Math.round(value))}`;
const fmtDate = (value: string) => {
	if (!value) return "-";
	const date = new Date(value);
	return Number.isNaN(date.getTime())
		? value
		: new Intl.DateTimeFormat("id-ID", {
				day: "numeric",
				month: "short",
				year: "numeric",
			}).format(date);
};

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
				<Separator />
				<StatusRow
					label="QRIS Sumopod"
					ready={data.connections.sumopodQrisConfigured}
				/>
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
					{data.connections.adminApiSource}
				</p>
				<div className="flex min-w-0 flex-col gap-1.5">
					<Label className="text-xs">Admin API key KukerKey</Label>
					<Input
						type="password"
						autoComplete="off"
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
					<Button
						variant="outline"
						disabled={adminConfigDelete.isPending}
						onClick={() => adminConfigDelete.mutate()}
					>
						Hapus konfigurasi
					</Button>
				</div>
				{msg ? <p className="text-sm text-muted-foreground">{msg}</p> : null}
			</CardContent>
		</Card>
	);
}

function PartError({ message }: { message?: string }) {
	if (!message) return null;
	return (
		<p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
			{message}
		</p>
	);
}

function StatCard({
	label,
	value,
	hint,
}: {
	label: string;
	value: string;
	hint?: string;
}) {
	return (
		<Card>
			<CardContent className="p-4 sm:p-5">
				<p className="text-xs text-muted-foreground">{label}</p>
				<p className="mt-1 text-xl font-semibold leading-tight sm:text-2xl">
					{value}
				</p>
				{hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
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
				<StatCard label="Total user" value={fmtNum(data.users?.length ?? 0)} />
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
					label="Revenue tercatat"
					value={fmtIdr(data.analytics?.totals.revenueIdr ?? 0)}
					hint={`Modal ${fmtIdr(data.analytics?.totals.upstreamCostIdr ?? 0)}`}
				/>
			</div>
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
					<CardTitle>User terdaftar</CardTitle>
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

function ModelSection({ data }: { data: Dashboard }) {
	return (
		<div className="flex flex-col gap-4">
			<PartError message={data.errors.models} />
			<div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
				{(data.models ?? []).map((model) => (
					<Card key={model.slug}>
						<CardContent className="p-4">
							<p className="break-all text-sm font-medium leading-snug">
								{model.slug}
							</p>
							<p className="mt-1 text-xs text-muted-foreground">
								{model.providers.join(", ") || "Provider tidak tercatat"}
							</p>
							<div className="mt-3 flex flex-wrap gap-1.5">
								<Badge variant={model.servable ? "default" : "outline"}>
									{model.servable ? "Servable" : "Tidak servable"}
								</Badge>
								{model.isFree && <Badge variant="secondary">Gratis</Badge>}
								{model.uncensored && (
									<Badge variant="secondary">Uncensored</Badge>
								)}
								{model.zdr && <Badge variant="outline">ZDR</Badge>}
							</div>
						</CardContent>
					</Card>
				))}
			</div>
		</div>
	);
}

function HargaSection({ data }: { data: Dashboard }) {
	const models = [...(data.models ?? [])].sort(
		(a, b) => a.inputPriceIdr - b.inputPriceIdr,
	);
	return (
		<div className="flex flex-col gap-4">
			<PartError message={data.errors.models} />
			<Card>
				<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
					<CardTitle>Harga jual per 1M token</CardTitle>
					<CardDescription>
						Harga yang dilihat pelanggan di katalog, urut dari input termurah.
					</CardDescription>
				</CardHeader>
				<CardContent className="p-0">
					<div className="overflow-x-auto">
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Model</TableHead>
									<TableHead className="text-right">Input</TableHead>
									<TableHead className="text-right">Output</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{models.map((model) => (
									<TableRow key={model.slug}>
										<TableCell className="max-w-56 break-all font-medium">
											{model.slug}
											{model.isFree && (
												<Badge className="ml-2" variant="secondary">
													Gratis
												</Badge>
											)}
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
	const maxRequests = Math.max(1, ...series.map((row) => row.requests));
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
				<StatCard label="Revenue 14 hari" value={fmtIdr(revenue)} />
				<StatCard label="Modal 14 hari" value={fmtIdr(cost)} />
				<StatCard label="Margin 14 hari" value={fmtIdr(revenue - cost)} />
			</div>
			<Card>
				<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
					<CardTitle>Request per hari</CardTitle>
				</CardHeader>
				<CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
					<div className="flex h-32 items-end gap-1.5">
						{series.map((row) => (
							<div
								key={row.bucket}
								className="flex min-w-0 flex-1 flex-col items-center gap-1"
								title={`${fmtDate(row.bucket)}: ${fmtNum(row.requests)} request`}
							>
								<span className="text-[10px] text-muted-foreground">
									{row.requests > 0 ? fmtNum(row.requests) : ""}
								</span>
								<div
									className="w-full rounded-t bg-primary/70"
									style={{
										height: `${Math.max(3, (row.requests / maxRequests) * 96)}px`,
									}}
								/>
								<span className="hidden text-[10px] text-muted-foreground sm:block">
									{fmtDate(row.bucket).replace(/ \d{4}$/, "")}
								</span>
							</div>
						))}
					</div>
				</CardContent>
			</Card>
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
										<TableCell className="max-w-56 break-all font-medium">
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

function PaketSection({ data }: { data: Dashboard }) {
	return (
		<div className="grid gap-4 xl:grid-cols-2">
			<Card>
				<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
					<CardTitle>Paket dan kuota masih di SumoRouter</CardTitle>
					<CardDescription className="leading-5">
						Paket token dan Kuota Gratis Harian saat ini dikelola di dashboard
						SumoRouter, belum dipindah ke KukerNet. Halaman ini tidak
						menampilkan data paket supaya tidak mengarang angka.
					</CardDescription>
				</CardHeader>
				<CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
					<ol className="grid grid-cols-2 gap-2 text-sm sm:flex sm:flex-wrap sm:items-center">
						{["Pelanggan", "Adapter KukerKey", "AxonHub", "Provider"].map(
							(item, index, items) => (
								<li
									key={item}
									className="flex min-w-0 items-center gap-2 sm:gap-2"
								>
									<span className="flex min-h-11 w-full min-w-0 flex-col justify-center rounded-md border px-3 py-2 leading-snug sm:w-auto sm:min-h-0">
										<span className="font-medium sm:font-normal">{item}</span>
									</span>
									{index < items.length - 1 && (
										<ArrowRight className="hidden size-4 shrink-0 text-muted-foreground sm:block" />
									)}
								</li>
							),
						)}
					</ol>
					<p className="mt-4 text-sm leading-6 text-muted-foreground">
						Nanti saldo, paket, kuota gratis, harga, modal, dan margin dijaga
						adapter sebelum request diteruskan. Sampai adapter tersambung,
						pengelolaan paket tetap di tempat yang sekarang.
					</p>
				</CardContent>
			</Card>
			<ConnectionsCard data={data} />
		</div>
	);
}

export function ShowKukerKey({
	section = "ringkasan",
}: {
	section?: KukerKeySection;
}) {
	const { data, isLoading, error } = api.kukerkey.dashboard.useQuery();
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
						<Badge variant="secondary">
							{data.configured ? "Data asli" : "Belum dikonfigurasi"}
						</Badge>
					</div>
					<p className="mt-1 max-w-xl text-sm leading-5 text-muted-foreground">
						{data.configured
							? "Data read-only dari Admin API KukerKey. Perubahan tetap dilakukan di dashboard SumoRouter."
							: "Admin API KukerKey belum dikonfigurasi, jadi belum ada data yang ditampilkan. Tempel kuncinya di section Pengaturan."}
					</p>
				</div>
			</header>

			{section === "pengaturan" ? (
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
								Tempel Admin API key KukerKey di section Pengaturan untuk
								menampilkan data asli di halaman ini. Kuncinya disimpan
								terenkripsi di server dan tidak pernah dikirim ke browser.
							</CardDescription>
						</CardHeader>
					</Card>
					<ConnectionsCard data={data} />
				</div>
			) : section === "ringkasan" ? (
				<Ringkasan data={data} />
			) : section === "user" ? (
				<UserSection data={data} />
			) : section === "model-provider" ? (
				<ModelSection data={data} />
			) : section === "harga" ? (
				<HargaSection data={data} />
			) : section === "paket-kuota" ? (
				<PaketSection data={data} />
			) : section === "pembayaran" ? (
				<PembayaranSection data={data} />
			) : section === "usage-margin" ? (
				<UsageSection data={data} />
			) : (
				<div className="grid gap-4 xl:grid-cols-2">
					<ConnectionsCard data={data} />
					<Card>
						<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
							<CardTitle>Support</CardTitle>
							<CardDescription className="leading-5">
								"Keluhan pelanggan saat ini masuk lewat WhatsApp dan email,
								belum ada antrean support di KukerNet."
							</CardDescription>
						</CardHeader>
					</Card>
				</div>
			)}

			<section>
				<h2 className="mb-3 text-base font-medium">Area pengelolaan</h2>
				<div className="overflow-hidden rounded-xl border">
					{data.sections.map((item, index) => (
						<div key={item}>
							{index > 0 && <Separator />}
							<div
								aria-current={item === section ? "page" : undefined}
								className={cn(
									"grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3",
									item === section && "bg-primary/10 text-primary",
								)}
							>
								<span className="min-w-0 text-sm leading-snug font-medium">
									{KUKERKEY_SECTIONS.find((entry) => entry.slug === item)
										?.label || item}
								</span>
								<span className="text-right text-xs leading-snug text-muted-foreground sm:text-sm">
									{item === section ? "Aktif" : "Di sidebar"}
								</span>
							</div>
						</div>
					))}
				</div>
			</section>
		</div>
	);
}
