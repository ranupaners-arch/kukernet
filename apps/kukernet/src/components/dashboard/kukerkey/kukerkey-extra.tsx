import type { inferRouterOutputs } from "@trpc/server";
import {
	CircleDollarSign,
	type LucideIcon,
	Megaphone,
	TicketPercent,
	Users,
} from "lucide-react";
import { useState } from "react";
import type { AppRouter } from "@/server/api/root";
import {
	KukerEmpty,
	KukerError,
	KukerPagination,
	KukerSearch,
	KukerStatusBadge,
	paginate,
} from "~/components/dashboard/kuker-shared-ui";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "~/components/ui/card";
import { Separator } from "~/components/ui/separator";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "~/components/ui/table";
import type { KukerKeyMarketingTab } from "~/lib/kuker-sections";
import {
	AnnouncementToggle,
	CouponToggle,
	isAdapter,
	MarketingActions,
	PackageForm,
	ProviderActions,
	providerStatusLabel,
	TicketActions,
} from "./kukerkey-actions";

type Dashboard = inferRouterOutputs<AppRouter>["kukerkey"]["dashboard"];

export { fmtDate, fmtIdr, fmtIdrPrecise, fmtNum } from "~/lib/kuker-format";

import { fmtDate, fmtIdr, fmtIdrPrecise, fmtNum } from "~/lib/kuker-format";

export function StatusDot({
	tone,
}: {
	tone: "green" | "yellow" | "red" | "gray";
}) {
	const color =
		tone === "green"
			? "bg-emerald-500"
			: tone === "yellow"
				? "bg-amber-500"
				: tone === "red"
					? "bg-red-500"
					: "bg-zinc-400";
	return (
		<span
			aria-hidden
			className={`inline-block size-2 shrink-0 rounded-full ${color}`}
		/>
	);
}

export function PartError({ message }: { message?: string }) {
	if (!message) return null;
	return <KukerError message={message} />;
}

export function StatCard({
	label,
	value,
	hint,
	icon: Icon,
}: {
	label: string;
	value: string;
	hint?: string;
	icon?: LucideIcon;
}) {
	return (
		<Card className="h-full min-w-0">
			<CardContent className="flex h-full flex-col p-5">
				<p className="flex items-start gap-1.5 text-xs uppercase leading-snug tracking-wider text-muted-foreground">
					{Icon && <Icon className="mt-0.5 size-3.5 shrink-0" />}
					<span className="min-w-0 break-words">{label}</span>
				</p>
				<p className="mt-1 whitespace-nowrap text-xl font-semibold tracking-tight tabular-nums min-[400px]:text-2xl sm:text-3xl">
					{value}
				</p>
				{hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
			</CardContent>
		</Card>
	);
}

function SectionCard({
	title,
	description,
	children,
	search,
}: {
	title: string;
	description?: string;
	children: React.ReactNode;
	search?: React.ReactNode;
}) {
	return (
		<Card>
			<CardHeader>
				<CardTitle>{title}</CardTitle>
				{description && <CardDescription>{description}</CardDescription>}
				{search}
			</CardHeader>
			<CardContent className="p-0">{children}</CardContent>
		</Card>
	);
}

export function PaketSection({ data }: { data: Dashboard }) {
	return (
		<div className="flex flex-col gap-4">
			<PartError message={data.errors.packages} />
			{isAdapter(data) && (
				<div className="flex flex-wrap items-center justify-end gap-2">
					<PackageForm enabled={isAdapter(data)} />
				</div>
			)}
			<div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
				{[...(data.packages ?? [])]
					.sort((a, b) => a.priceIdr - b.priceIdr)
					.map((pkg) => (
						<Card key={pkg.id}>
							<CardContent className="flex flex-col gap-2 p-4 sm:p-5">
								<div className="flex items-center justify-between gap-2">
									<p className="font-semibold">{pkg.name}</p>
									<Badge
										variant={pkg.active ? "green" : "blank"}
										className="h-auto min-h-5 px-2 py-0.5"
									>
										{pkg.active ? "Aktif" : "Nonaktif"}
									</Badge>
								</div>
								{pkg.description ? (
									<p className="text-sm text-muted-foreground">
										{pkg.description}
									</p>
								) : null}
								<p className="text-2xl font-semibold tracking-tight">
									{fmtIdr(pkg.priceIdr)}
								</p>
								<p className="text-xs text-muted-foreground">
									{fmtNum(pkg.tokens)} token · {fmtNum(pkg.validDays)} hari ·
									terjual {fmtNum(pkg.sold)} · pemegang aktif{" "}
									{fmtNum(pkg.activeHolders)}
								</p>
								<p
									className="break-all text-xs text-muted-foreground"
									title={pkg.models.join(", ")}
								>
									Model: {pkg.models.join(", ") || "-"}
								</p>
								<PackageForm pkg={pkg} enabled={isAdapter(data)} />
							</CardContent>
						</Card>
					))}
			</div>
			{(data.packages?.length ?? 0) === 0 && (
				<KukerEmpty
					text="Belum ada paket token."
					hint="Buat paket pertama dengan tombol Paket baru."
				/>
			)}
		</div>
	);
}

export function VirtualKeysSection({ data }: { data: Dashboard }) {
	const [query, setQuery] = useState("");
	const [page, setPage] = useState(1);
	const keys = (data.virtualKeys ?? []).filter((key) => {
		const q = query.trim().toLowerCase();
		if (!q) return true;
		return `${key.name} ${key.ownerName} ${key.ownerEmail} ${key.keyPrefix}`
			.toLowerCase()
			.includes(q);
	});
	const keyPage = paginate(keys, page, 20);
	return (
		<div className="flex flex-col gap-4">
			<PartError message={data.errors.virtualKeys} />
			<SectionCard
				title="Kunci Virtual"
				description="Hanya untuk dilihat di sini. Pelanggan membuat dan mencabut kuncinya sendiri di dashboard KukerKey."
				search={
					<KukerSearch
						className="mt-2"
						placeholder="Cari nama kunci atau pemilik"
						label="Cari kunci virtual"
						value={query}
						onChange={(v) => {
							setQuery(v);
							setPage(1);
						}}
					/>
				}
			>
				<div className="overflow-x-auto">
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Key</TableHead>
								<TableHead className="hidden md:table-cell">Pemilik</TableHead>
								<TableHead>Status</TableHead>
								<TableHead className="text-right">Terpakai</TableHead>
								<TableHead className="hidden text-right sm:table-cell">
									Limit
								</TableHead>
								<TableHead className="hidden lg:table-cell">
									Terakhir dipakai
								</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{keyPage.rows.map((key) => (
								<TableRow key={key.id}>
									<TableCell className="max-w-44 font-medium">
										<span className="block truncate">{key.name || "-"}</span>
										<span className="block truncate text-xs font-normal text-muted-foreground">
											{key.keyPrefix}
										</span>
										<span className="block truncate text-xs font-normal text-muted-foreground md:hidden">
											{key.ownerEmail}
										</span>
									</TableCell>
									<TableCell className="hidden max-w-52 truncate md:table-cell">
										{key.ownerName || key.ownerEmail || "-"}
									</TableCell>
									<TableCell>
										<KukerStatusBadge status={key.status || "-"} />
									</TableCell>
									<TableCell className="whitespace-nowrap text-right">
										{fmtIdrPrecise(key.usageIdr)}
									</TableCell>
									<TableCell className="hidden whitespace-nowrap text-right sm:table-cell">
										{key.creditLimitIdr != null && key.creditLimitIdr > 0
											? fmtIdr(key.creditLimitIdr)
											: "Tanpa limit tercatat"}
									</TableCell>
									<TableCell className="hidden whitespace-nowrap lg:table-cell">
										{fmtDate(key.lastUsedAt)}
									</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				</div>
				{keys.length === 0 ? (
					<KukerEmpty
						text={
							query
								? "Tidak ada kunci cocok dengan pencarian."
								: "Belum ada kunci virtual."
						}
					/>
				) : null}
				<KukerPagination
					page={keyPage.page}
					total={keys.length}
					pageSize={20}
					onPage={setPage}
				/>
			</SectionCard>
		</div>
	);
}

export function ProviderSection({ data }: { data: Dashboard }) {
	const lastCheck = (slug: string, name: string) => {
		const times = (data.monitor?.models ?? [])
			.filter(
				(m) => m.lastAt && m.providers.some((x) => x === slug || x === name),
			)
			.map((m) => m.lastAt)
			.sort();
		return times.at(-1) ?? "";
	};
	return (
		<div className="flex flex-col gap-4">
			<PartError message={data.errors.providers} />
			<SectionCard title="Provider">
				<div className="flex flex-col divide-y">
					{(data.providers ?? []).map((provider) => {
						const proven = provider.status === "proven_upstream";
						const checked = lastCheck(provider.slug, provider.name);
						return (
							<div
								key={provider.slug}
								className="flex min-w-0 flex-col gap-2 p-4 sm:flex-row sm:items-center sm:gap-4"
							>
								<div className="min-w-0 flex-1">
									<p className="flex items-center gap-2 font-medium">
										<StatusDot
											tone={
												proven || (!isAdapter(data) && provider.active)
													? "green"
													: provider.keyConfigured
														? "yellow"
														: "gray"
											}
										/>
										<span className="truncate" title={provider.name}>
											{provider.name}
										</span>
									</p>
									<p
										className="truncate pl-4 text-xs text-muted-foreground"
										title={provider.baseUrl}
									>
										{provider.slug} · {provider.baseUrl}
									</p>
									<p className="pl-4 text-xs text-muted-foreground">
										{fmtNum(provider.activeModels)} model aktif · key{" "}
										{provider.keyConfigured ? "terisi" : "belum diset"}
										{checked ? ` · request terakhir ${fmtDate(checked)}` : ""}
									</p>
								</div>
								<Badge
									className="shrink-0 self-start sm:self-center"
									variant={proven ? "green" : "blank"}
								>
									{isAdapter(data)
										? providerStatusLabel(provider.status)
										: provider.active
											? "Aktif"
											: "Nonaktif"}
								</Badge>
								{isAdapter(data) && (
									<div className="shrink-0">
										<ProviderActions
											provider={provider}
											enabled={isAdapter(data)}
										/>
									</div>
								)}
							</div>
						);
					})}
				</div>
			</SectionCard>
			{isAdapter(data) && data.excludedProviders.length > 0 && (
				<SectionCard title="Provider tidak dipakai">
					<div className="flex flex-col divide-y">
						{data.excludedProviders.map((item) => (
							<p key={item.slug} className="p-4 text-sm">
								<span className="font-medium">{item.slug}</span>{" "}
								<span className="text-muted-foreground">{item.reason}</span>
							</p>
						))}
					</div>
				</SectionCard>
			)}
		</div>
	);
}

export function RequestLogsSection({ data }: { data: Dashboard }) {
	const [query, setQuery] = useState("");
	const [tab, setTab] = useState<"semua" | "sukses" | "error">("semua");
	const all = data.logs ?? [];
	const sukses = all.filter((l) => l.statusCode >= 200 && l.statusCode < 300);
	const error = all.filter((l) => !(l.statusCode >= 200 && l.statusCode < 300));
	const base = tab === "sukses" ? sukses : tab === "error" ? error : all;
	const [page, setPage] = useState(1);
	const sourceLabel = (source: string) =>
		source === "balance"
			? "Saldo"
			: source === "free_quota"
				? "Kuota gratis"
				: source === "free_model"
					? "Model gratis"
					: source === "playground"
						? "Playground"
						: source;
	const logs = base.filter((log) => {
		const q = query.trim().toLowerCase();
		if (!q) return true;
		return `${log.model} ${sourceLabel(log.provider)}${log.keyName ? ` kunci ${log.keyName}` : ""} ${log.userEmail} ${log.statusCode}`
			.toLowerCase()
			.includes(q);
	});
	const logPage = paginate(logs, page, 20);
	const fmtLatency = (ms: number) =>
		ms <= 0
			? "-"
			: ms >= 1000
				? `${(ms / 1000).toLocaleString("id-ID", { maximumFractionDigits: 1 })} s`
				: `${fmtNum(ms)} ms`;
	return (
		<div className="flex flex-col gap-4">
			<PartError message={data.errors.logs} />
			<div className="flex flex-wrap items-center gap-3">
				<div className="flex rounded-lg bg-muted p-1">
					{(
						[
							["semua", `Semua (${all.length})`],
							["sukses", `Sukses (${sukses.length})`],
							["error", `Error (${error.length})`],
						] as const
					).map(([key, label]) => (
						<button
							key={key}
							type="button"
							onClick={() => {
								setTab(key);
								setPage(1);
							}}
							aria-pressed={tab === key}
							className={`min-h-11 rounded-md px-3 py-1.5 text-sm font-medium sm:min-h-9 ${tab === key ? "bg-background shadow-sm" : "text-muted-foreground"}`}
						>
							{label}
						</button>
					))}
				</div>
				<KukerSearch
					placeholder="Cari model, sumber, pengguna, status"
					label="Cari log request"
					value={query}
					onChange={(v) => {
						setQuery(v);
						setPage(1);
					}}
				/>
			</div>
			<SectionCard
				title="Log Request"
				description={`Menampilkan ${fmtNum(logs.length)} dari ${fmtNum(all.length)} log terakhir yang diambil.`}
			>
				<div className="overflow-x-auto">
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Waktu</TableHead>
								<TableHead>Model</TableHead>
								<TableHead className="hidden md:table-cell">User</TableHead>
								<TableHead className="text-right">Latensi</TableHead>
								<TableHead className="text-right">Pendapatan</TableHead>
								<TableHead className="text-right">Margin</TableHead>
								<TableHead>Status</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{logPage.rows.map((log) => {
								const profit = log.revenueIdr - log.costIdr;
								const ok = log.statusCode >= 200 && log.statusCode < 300;
								return (
									<TableRow key={log.id}>
										<TableCell className="whitespace-nowrap text-xs">
											{fmtDate(log.createdAt)}
										</TableCell>
										<TableCell className="max-w-40 whitespace-normal font-medium">
											<span className="block break-all" title={log.model}>
												{log.model}
											</span>
											<span className="block truncate text-xs font-normal text-muted-foreground">
												{sourceLabel(log.provider)}
												{log.keyName ? ` · kunci ${log.keyName}` : ""}
												{log.errorType ? ` · ${log.errorType}` : ""}
												<span className="block truncate md:hidden">
													{log.userEmail}
												</span>
											</span>
										</TableCell>
										<TableCell className="hidden max-w-48 truncate md:table-cell">
											{log.userEmail}
										</TableCell>
										<TableCell className="whitespace-nowrap text-right">
											{fmtLatency(log.latencyMs)}
											{log.ttftMs != null && (
												<span className="block text-xs text-muted-foreground">
													TTFT {fmtLatency(log.ttftMs)}
												</span>
											)}
										</TableCell>
										<TableCell className="whitespace-nowrap text-right">
											{fmtIdrPrecise(log.revenueIdr)}
											<span className="block text-xs text-muted-foreground">
												{log.revenueIdr === 0 && log.costIdr === 0
													? "Model gratis"
													: "Bayar per pemakaian"}
											</span>
										</TableCell>
										<TableCell
											className={`whitespace-nowrap text-right font-medium ${profit < 0 ? "text-destructive" : ""}`}
										>
											{profit < 0 ? "-" : ""}
											{fmtIdrPrecise(Math.abs(profit))}
											<span className="block text-xs font-normal text-muted-foreground">
												-{fmtIdrPrecise(log.costIdr)}
											</span>
										</TableCell>
										<TableCell>
											<span className="flex items-center gap-1.5">
												<StatusDot tone={ok ? "green" : "red"} />
												{log.statusCode || "-"}
											</span>
										</TableCell>
									</TableRow>
								);
							})}
						</TableBody>
					</Table>
				</div>
				{logs.length === 0 ? (
					<KukerEmpty text="Tidak ada request cocok." />
				) : null}
				<KukerPagination
					page={logPage.page}
					total={logs.length}
					pageSize={20}
					onPage={setPage}
				/>
			</SectionCard>
		</div>
	);
}

export function TiketSection({ data }: { data: Dashboard }) {
	return (
		<div className="flex flex-col gap-4">
			<PartError message={data.errors.tickets} />
			<SectionCard title="Tiket Bantuan">
				<div className="overflow-x-auto">
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Subjek</TableHead>
								<TableHead className="hidden md:table-cell">Dari</TableHead>
								<TableHead>Status</TableHead>
								<TableHead className="hidden sm:table-cell">
									Prioritas
								</TableHead>
								<TableHead className="hidden lg:table-cell">Dibuat</TableHead>
								{isAdapter(data) && <TableHead>Aksi</TableHead>}
							</TableRow>
						</TableHeader>
						<TableBody>
							{(data.tickets?.items ?? []).map((ticket) => (
								<TableRow key={ticket.id}>
									<TableCell className="max-w-56 truncate font-medium">
										{ticket.subject || "-"}
									</TableCell>
									<TableCell className="hidden max-w-48 truncate md:table-cell">
										{ticket.email || "-"}
									</TableCell>
									<TableCell>
										<KukerStatusBadge status={ticket.status || "-"} />
									</TableCell>
									<TableCell className="hidden sm:table-cell">
										{ticket.priority === "high"
											? "Tinggi"
											: ticket.priority === "low"
												? "Rendah"
												: ticket.priority === "normal" ||
														ticket.priority === "medium"
													? "Sedang"
													: ticket.priority || "-"}
									</TableCell>
									<TableCell className="hidden whitespace-nowrap lg:table-cell">
										{fmtDate(ticket.createdAt)}
									</TableCell>
									{isAdapter(data) && (
										<TableCell>
											<TicketActions
												ticket={ticket}
												enabled={isAdapter(data)}
											/>
										</TableCell>
									)}
								</TableRow>
							))}
						</TableBody>
					</Table>
				</div>
				{(data.tickets?.items.length ?? 0) === 0 ? (
					<KukerEmpty text="Belum ada tiket bantuan." />
				) : null}
			</SectionCard>
		</div>
	);
}

export function MarketingSection({
	data,
	tab,
}: {
	data: Dashboard;
	// Tanpa tab tampil semua; tab kupon/pengumuman/afiliasi
	// memfilter isi halaman ini.
	tab?: KukerKeyMarketingTab;
}) {
	const marketing = data.marketing;
	const show = (part: KukerKeyMarketingTab) => !tab || tab === part;
	return (
		<div className="flex flex-col gap-4">
			<MarketingActions data={data} show={tab} />
			<div
				className={
					tab === "afiliasi"
						? "grid grid-cols-2 gap-3 lg:max-w-2xl"
						: tab
							? "grid max-w-sm gap-3"
							: "grid grid-cols-2 gap-3 lg:grid-cols-4"
				}
			>
				{show("kupon") && (
					<StatCard
						icon={TicketPercent}
						label="Kupon"
						value={fmtNum(marketing?.coupons.length ?? 0)}
					/>
				)}
				{show("pengumuman") && (
					<StatCard
						icon={Megaphone}
						label="Pengumuman"
						value={fmtNum(marketing?.announcements.length ?? 0)}
					/>
				)}
				{show("afiliasi") && (
					<StatCard
						icon={Users}
						label="Pengguna afiliasi"
						value={fmtNum(marketing?.affiliates.total ?? 0)}
						hint={`${fmtNum(marketing?.affiliates.clicks ?? 0)} klik · ${fmtNum(marketing?.affiliates.registrants ?? 0)} daftar`}
					/>
				)}
				{show("afiliasi") && (
					<StatCard
						icon={CircleDollarSign}
						label="Komisi afiliasi"
						value={fmtIdr(marketing?.affiliates.commissionIdr ?? 0)}
						hint={`Menunggu ${fmtIdr(marketing?.affiliates.pendingIdr ?? 0)} · cair ${fmtIdr(marketing?.affiliates.paidIdr ?? 0)}`}
					/>
				)}
			</div>
			{show("afiliasi") && (
				<SectionCard title="Afiliasi teratas">
					<div className="flex flex-col divide-y">
						{(marketing?.affiliates.items ?? [])
							.filter(
								(a) => a.clicks > 0 || a.registrants > 0 || a.pendingIdr > 0,
							)
							.slice(0, 10)
							.map((a) => (
								<div
									key={a.code}
									className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 p-4 text-sm"
								>
									<span
										className="min-w-0 flex-1 truncate font-medium"
										title={a.email}
									>
										{a.name || a.email}{" "}
										<span className="font-normal text-muted-foreground">
											· {a.code}
										</span>
									</span>
									<span className="text-muted-foreground">
										{fmtNum(a.clicks)} klik · {fmtNum(a.registrants)} daftar
									</span>
									<span className="font-medium">
										{fmtIdr(a.availableIdr + a.pendingIdr)}
									</span>
								</div>
							))}
						{(marketing?.affiliates.items ?? []).every(
							(a) =>
								a.clicks === 0 && a.registrants === 0 && a.pendingIdr === 0,
						) && <KukerEmpty text="Belum ada aktivitas afiliasi." />}
					</div>
				</SectionCard>
			)}
			{show("kupon") && (
				<SectionCard title="Kupon">
					<div className="overflow-x-auto">
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Kode</TableHead>
									<TableHead>Status</TableHead>
									<TableHead className="text-right">Terpakai</TableHead>
									<TableHead className="hidden sm:table-cell">
										Kedaluwarsa
									</TableHead>
									{isAdapter(data) && <TableHead>Aksi</TableHead>}
								</TableRow>
							</TableHeader>
							<TableBody>
								{(marketing?.coupons ?? []).map((coupon) => (
									<TableRow key={coupon.code}>
										<TableCell className="font-medium">
											{coupon.code}
											<span className="block text-xs font-normal text-muted-foreground">
												saldo {fmtIdr(coupon.value)}
												{coupon.maxRedemptions
													? ` · maks ${fmtNum(coupon.maxRedemptions)}`
													: ""}
											</span>
										</TableCell>
										<TableCell>
											<Badge
												variant={coupon.active ? "green" : "blank"}
												className="h-auto min-h-5 px-2 py-0.5"
											>
												{coupon.active ? "Aktif" : "Nonaktif"}
											</Badge>
										</TableCell>
										<TableCell className="text-right">
											{fmtNum(coupon.used)}
										</TableCell>
										<TableCell className="hidden whitespace-nowrap sm:table-cell">
											{fmtDate(coupon.expiresAt)}
										</TableCell>
										{isAdapter(data) && (
											<TableCell>
												<CouponToggle
													code={coupon.code}
													active={coupon.active}
													enabled={isAdapter(data)}
												/>
											</TableCell>
										)}
									</TableRow>
								))}
							</TableBody>
						</Table>
					</div>
					{(marketing?.coupons.length ?? 0) === 0 ? (
						<KukerEmpty
							text="Belum ada kupon."
							hint="Buat kupon pertama dengan tombol Kupon baru di atas."
						/>
					) : null}
				</SectionCard>
			)}
			{show("pengumuman") && (
				<SectionCard title="Pengumuman">
					<div className="flex flex-col p-4 pt-4 sm:p-6 sm:pt-4">
						{(marketing?.announcements ?? []).map((item, index) => (
							<div key={`${item.title}-${index}`}>
								{index > 0 && <Separator className="my-3" />}
								<div className="flex flex-wrap items-center justify-between gap-2">
									<p className="min-w-0 truncate text-sm font-medium">
										{item.title || "-"}
									</p>
									<span className="flex items-center gap-2">
										<Badge
											variant={item.active ? "green" : "blank"}
											className="h-auto min-h-5 px-2 py-0.5"
										>
											{item.active ? "Aktif" : "Nonaktif"}
										</Badge>
										<AnnouncementToggle
											id={item.id}
											active={item.active}
											enabled={isAdapter(data)}
										/>
									</span>
								</div>
								<p className="text-xs text-muted-foreground">
									{fmtDate(item.createdAt)}
								</p>
							</div>
						))}
						{(marketing?.announcements.length ?? 0) === 0 ? (
							<KukerEmpty
								text="Belum ada pengumuman."
								hint="Buat pengumuman pertama dengan tombol Pengumuman baru di atas."
							/>
						) : null}
					</div>
				</SectionCard>
			)}
		</div>
	);
}

export function SystemLogsSection({ data }: { data: Dashboard }) {
	const [query, setQuery] = useState("");
	const [page, setPage] = useState(1);
	const audit = (data.audit ?? []).filter((row) => {
		const q = query.trim().toLowerCase();
		if (!q) return true;
		return `${row.action} ${row.actorEmail} ${row.targetType} ${row.detail}`
			.toLowerCase()
			.includes(q);
	});
	const auditPage = paginate(audit, page, 20);
	return (
		<div className="flex flex-col gap-4">
			<PartError message={data.errors.audit} />
			<SectionCard
				title="Log Sistem"
				description={`Audit admin, ${fmtNum(audit.length)} baris cocok.`}
				search={
					<KukerSearch
						className="mt-2"
						placeholder="Cari aksi, pelaku, atau target"
						label="Cari log sistem"
						value={query}
						onChange={(v) => {
							setQuery(v);
							setPage(1);
						}}
					/>
				}
			>
				<div className="overflow-x-auto">
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Waktu</TableHead>
								<TableHead>Aksi</TableHead>
								<TableHead className="hidden md:table-cell">Pelaku</TableHead>
								<TableHead className="hidden lg:table-cell">IP</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{auditPage.rows.map((row) => (
								<TableRow key={row.id}>
									<TableCell className="whitespace-nowrap text-xs">
										{fmtDate(row.createdAt)}
									</TableCell>
									<TableCell className="max-w-64 break-all font-medium">
										{row.action}
									</TableCell>
									<TableCell className="hidden max-w-52 truncate md:table-cell">
										{row.actorEmail}
									</TableCell>
									<TableCell className="hidden lg:table-cell">
										{row.ip || "-"}
									</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				</div>
				{audit.length === 0 ? <KukerEmpty text="Tidak ada log cocok." /> : null}
				<KukerPagination
					page={auditPage.page}
					total={audit.length}
					pageSize={20}
					onPage={setPage}
				/>
			</SectionCard>
			{data.security && (
				<SectionCard title="Keamanan">
					<div className="flex flex-col gap-3 p-4 sm:p-6">
						<div className="flex flex-wrap gap-1.5">
							{Object.entries(data.security.byType).map(([type, count]) => (
								<Badge
									key={type}
									variant="blank"
									className="h-auto min-h-5 px-2 py-0.5"
								>
									{type === "honeypot" ? "Jebakan bot" : type}: {fmtNum(count)}
								</Badge>
							))}
							{data.security.eventsTotal === 0 && (
								<span className="text-sm text-muted-foreground">
									Belum ada kejadian keamanan.
								</span>
							)}
						</div>
						<p className="text-xs text-muted-foreground">
							Batas IP {fmtNum(data.security.config.ipPerMinute)}/menit,
							kegagalan login maks{" "}
							{fmtNum(data.security.config.authFailuresPer10m)}/10 menit,
							kegagalan token admin maks{" "}
							{fmtNum(data.security.config.adminFailuresPer10m)}/10 menit,
							blokir {fmtNum(data.security.config.blockMinutes)} menit. Jebakan
							bot: {data.security.honeypotPaths.length} jalur.
						</p>
						{data.security.recent.slice(0, 20).map((event) => (
							<div
								key={event.id}
								className="flex flex-wrap items-center justify-between gap-2 text-sm"
							>
								<span className="min-w-0 break-all">
									<Badge
										variant="yellow"
										className="h-auto min-h-5 px-2 py-0.5"
									>
										{event.type === "honeypot" ? "Jebakan bot" : event.type}
									</Badge>{" "}
									{event.method} {event.path}
								</span>
								<span className="text-xs text-muted-foreground">
									{event.ip} · {fmtDate(event.createdAt)}
								</span>
							</div>
						))}
						{data.security.blockedIps.length > 0 ? (
							<p className="text-xs text-muted-foreground">
								IP diblokir:{" "}
								{data.security.blockedIps
									.map((b) => `${b.ip} sampai ${fmtDate(b.until)}`)
									.join("; ")}
							</p>
						) : null}
						{data.security.recent.length > 20 ? (
							<p className="text-xs text-muted-foreground">
								Menampilkan 20 kejadian terbaru dari{" "}
								{fmtNum(data.security.eventsTotal)}.
							</p>
						) : null}
					</div>
				</SectionCard>
			)}
		</div>
	);
}

export function CopyBlock({ text }: { text: string }) {
	const [copied, setCopied] = useState(false);
	return (
		<div className="min-w-0 max-w-full">
			<div className="mb-1 flex justify-end">
				<Button
					size="sm"
					variant="outline"
					className="min-h-11 sm:min-h-9"
					onClick={async () => {
						await navigator.clipboard.writeText(text).catch(() => undefined);
						setCopied(true);
						setTimeout(() => setCopied(false), 2000);
					}}
				>
					{copied ? "Tersalin" : "Salin"}
				</Button>
			</div>
			<pre className="max-w-full whitespace-pre-wrap break-words rounded-lg bg-muted p-3 font-mono text-xs leading-5 [overflow-wrap:anywhere]">
				{text}
			</pre>
			<span aria-live="polite" className="sr-only">
				{copied ? "Tersalin ke papan klip" : ""}
			</span>
		</div>
	);
}
