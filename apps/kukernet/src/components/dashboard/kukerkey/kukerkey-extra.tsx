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
import { Separator } from "~/components/ui/separator";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "~/components/ui/table";
import type {
	KukerKeyMarketingTab,
	KukerKeyPengaturanTab,
} from "~/lib/kuker-sections";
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

export const fmtNum = (value: number) =>
	new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(value);
export const fmtIdr = (value: number) =>
	`Rp${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(Math.round(value))}`;
export const fmtDate = (value: string) => {
	if (!value) return "-";
	const date = new Date(value);
	return Number.isNaN(date.getTime())
		? value
		: new Intl.DateTimeFormat("id-ID", {
				day: "numeric",
				month: "short",
				year: "numeric",
				hour: "2-digit",
				minute: "2-digit",
			}).format(date);
};

export const fmtIdrPrecise = (value: number) =>
	value !== 0 && Math.abs(value) < 1
		? `Rp${value.toLocaleString("id-ID", { maximumFractionDigits: 4 })}`
		: fmtIdr(value);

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
	return (
		<p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
			{message}
		</p>
	);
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
		<Card className="min-w-0">
			<CardContent className="p-4 sm:p-5">
				<p className="flex items-center gap-1.5 text-xs text-muted-foreground">
					{Icon && <Icon className="size-3.5 shrink-0" />}
					<span className="truncate">{label}</span>
				</p>
				<p className="mt-1 break-words text-xl font-semibold leading-tight sm:text-2xl">
					{value}
				</p>
				{hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
			</CardContent>
		</Card>
	);
}

export function NotConnected({
	title,
	reason,
}: {
	title: string;
	reason: string;
}) {
	return (
		<Card>
			<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
				<div className="flex flex-wrap items-center gap-2">
					<CardTitle>{title}</CardTitle>
					<Badge variant="outline">Belum tersambung</Badge>
				</div>
				<CardDescription className="leading-5">{reason}</CardDescription>
			</CardHeader>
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
			<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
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
				{(data.packages ?? []).map((pkg) => (
					<Card key={pkg.id}>
						<CardContent className="flex flex-col gap-2 p-4 sm:p-5">
							<div className="flex items-center justify-between gap-2">
								<p className="font-semibold">{pkg.name}</p>
								<Badge variant={pkg.active ? "default" : "outline"}>
									{pkg.active ? "Aktif" : "Nonaktif"}
								</Badge>
							</div>
							<p className="text-sm text-muted-foreground">{pkg.description}</p>
							<p className="text-2xl font-semibold">{fmtIdr(pkg.priceIdr)}</p>
							<p className="text-xs text-muted-foreground">
								{fmtNum(pkg.tokens)} token · {fmtNum(pkg.validDays)} hari ·
								terjual {fmtNum(pkg.sold)} · pemegang aktif{" "}
								{fmtNum(pkg.activeHolders)}
							</p>
							<p className="break-all text-xs text-muted-foreground">
								Model: {pkg.models.join(", ") || "-"}
							</p>
							<PackageForm pkg={pkg} enabled={isAdapter(data)} />
						</CardContent>
					</Card>
				))}
			</div>
			{(data.packages?.length ?? 0) === 0 && (
				<p className="text-sm text-muted-foreground">Belum ada paket.</p>
			)}
		</div>
	);
}

export function VirtualKeysSection({ data }: { data: Dashboard }) {
	const [query, setQuery] = useState("");
	const keys = (data.virtualKeys ?? []).filter((key) => {
		const q = query.trim().toLowerCase();
		if (!q) return true;
		return `${key.name} ${key.ownerName} ${key.ownerEmail} ${key.keyPrefix}`
			.toLowerCase()
			.includes(q);
	});
	return (
		<div className="flex flex-col gap-4">
			<PartError message={data.errors.virtualKeys} />
			<SectionCard
				title="Virtual Keys"
				description={`${fmtNum(keys.length)} dari ${fmtNum(data.virtualKeys?.length ?? 0)} key · prefix ter-mask.`}
				search={
					<Input
						className="mt-2 max-w-sm"
						placeholder="Cari nama key atau pemilik"
						value={query}
						onChange={(e) => setQuery(e.target.value)}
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
							{keys.map((key) => (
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
										<Badge variant="secondary">{key.status || "-"}</Badge>
									</TableCell>
									<TableCell className="whitespace-nowrap text-right">
										{fmtIdr(key.usageIdr)}
									</TableCell>
									<TableCell className="hidden whitespace-nowrap text-right sm:table-cell">
										{key.creditLimitIdr > 0
											? fmtIdr(key.creditLimitIdr)
											: "Tanpa limit"}
									</TableCell>
									<TableCell className="hidden whitespace-nowrap lg:table-cell">
										{fmtDate(key.lastUsedAt)}
									</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				</div>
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
			<SectionCard
				title="Provider"
				description={`${fmtNum(data.providers?.length ?? 0)} provider${isAdapter(data) ? "" : " legacy, baca-saja"}.`}
			>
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
										{checked ? ` · terakhir dicek ${fmtDate(checked)}` : ""}
									</p>
								</div>
								<Badge
									className="shrink-0 self-start sm:self-center"
									variant={proven ? "default" : "outline"}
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
				<p className="text-sm text-muted-foreground">
					Tidak dipakai:{" "}
					{data.excludedProviders
						.map((item) => `${item.slug} (${item.reason})`)
						.join("; ")}
				</p>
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
	const logs = base.filter((log) => {
		const q = query.trim().toLowerCase();
		if (!q) return true;
		return `${log.model} ${log.provider} ${log.userEmail} ${log.statusCode}`
			.toLowerCase()
			.includes(q);
	});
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
				<div className="flex rounded-md border p-0.5">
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
							onClick={() => setTab(key)}
							className={`rounded px-3 py-1.5 text-sm ${tab === key ? "bg-muted font-medium" : "text-muted-foreground"}`}
						>
							{label}
						</button>
					))}
				</div>
				<Input
					className="max-w-sm"
					placeholder="Cari model, provider, user, status"
					value={query}
					onChange={(e) => setQuery(e.target.value)}
				/>
			</div>
			<SectionCard title="Request Logs">
				<div className="overflow-x-auto">
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Waktu</TableHead>
								<TableHead>Model</TableHead>
								<TableHead className="hidden md:table-cell">User</TableHead>
								<TableHead className="text-right">Latensi</TableHead>
								<TableHead className="text-right">Revenue</TableHead>
								<TableHead className="text-right">Profit</TableHead>
								<TableHead>Status</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{logs.map((log) => {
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
												{log.provider}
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
													: "Pay as you go"}
											</span>
										</TableCell>
										<TableCell
											className={`whitespace-nowrap text-right font-medium ${profit > 0 ? "text-emerald-500" : profit < 0 ? "text-red-500" : ""}`}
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
				{logs.length === 0 && (
					<p className="p-4 text-sm text-muted-foreground">
						Tidak ada request.
					</p>
				)}
			</SectionCard>
		</div>
	);
}

export function TiketSection({ data }: { data: Dashboard }) {
	return (
		<div className="flex flex-col gap-4">
			<PartError message={data.errors.tickets} />
			<SectionCard
				title="Tiket Support"
				description={`${fmtNum(data.tickets?.total ?? 0)} tiket.`}
			>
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
										<Badge variant="secondary">{ticket.status || "-"}</Badge>
									</TableCell>
									<TableCell className="hidden sm:table-cell">
										{ticket.priority || "-"}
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
				{(data.tickets?.items.length ?? 0) === 0 && (
					<p className="p-4 text-sm text-muted-foreground">Belum ada tiket.</p>
				)}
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
						label="Afiliasi"
						value={fmtNum(marketing?.affiliates.total ?? 0)}
						hint={`${fmtNum(marketing?.affiliates.clicks ?? 0)} klik · ${fmtNum(marketing?.affiliates.registrants ?? 0)} daftar`}
					/>
				)}
				{show("afiliasi") && (
					<StatCard
						icon={CircleDollarSign}
						label="Komisi afiliasi"
						value={fmtIdr(marketing?.affiliates.commissionIdr ?? 0)}
						hint={`Pending ${fmtIdr(marketing?.affiliates.pendingIdr ?? 0)} · cair ${fmtIdr(marketing?.affiliates.paidIdr ?? 0)}`}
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
						) && (
							<p className="p-4 text-sm text-muted-foreground">
								Belum ada aktivitas afiliasi.
							</p>
						)}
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
											<Badge variant={coupon.active ? "default" : "outline"}>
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
					{(marketing?.coupons.length ?? 0) === 0 && (
						<p className="p-4 text-sm text-muted-foreground">
							Belum ada kupon.
						</p>
					)}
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
										<Badge variant={item.active ? "default" : "outline"}>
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
						{(marketing?.announcements.length ?? 0) === 0 && (
							<p className="text-sm text-muted-foreground">
								Belum ada pengumuman.
							</p>
						)}
					</div>
				</SectionCard>
			)}
		</div>
	);
}

export function SystemLogsSection({ data }: { data: Dashboard }) {
	const [query, setQuery] = useState("");
	const audit = (data.audit ?? []).filter((row) => {
		const q = query.trim().toLowerCase();
		if (!q) return true;
		return `${row.action} ${row.actorEmail}`.toLowerCase().includes(q);
	});
	return (
		<div className="flex flex-col gap-4">
			<PartError message={data.errors.audit} />
			<SectionCard
				title="System Logs"
				description={`${fmtNum(audit.length)} aktivitas admin terakhir.`}
				search={
					<Input
						className="mt-2 max-w-sm"
						placeholder="Cari aksi atau pelaku"
						value={query}
						onChange={(e) => setQuery(e.target.value)}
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
							{audit.map((row) => (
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
			</SectionCard>
			{data.security && (
				<SectionCard
					title="Keamanan adapter"
					description={`${fmtNum(data.security.eventsTotal)} kejadian · ${fmtNum(data.security.blockedIps.length)} IP diblokir sementara.`}
				>
					<div className="flex flex-col gap-3 p-4 sm:p-6">
						<div className="flex flex-wrap gap-1.5">
							{Object.entries(data.security.byType).map(([type, count]) => (
								<Badge key={type} variant="secondary">
									{type}: {fmtNum(count)}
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
							blokir {fmtNum(data.security.config.blockMinutes)} menit.
							Honeypot: {data.security.honeypotPaths.join(", ")}.
						</p>
						{data.security.recent.slice(0, 20).map((event) => (
							<div
								key={event.id}
								className="flex flex-wrap items-center justify-between gap-2 text-sm"
							>
								<span className="min-w-0 break-all">
									<Badge variant="outline">{event.type}</Badge> {event.method}{" "}
									{event.path}
								</span>
								<span className="text-xs text-muted-foreground">
									{event.ip} · {fmtDate(event.createdAt)}
								</span>
							</div>
						))}
					</div>
				</SectionCard>
			)}
		</div>
	);
}

function SettingRow({
	label,
	value,
}: {
	label: string;
	value: string | boolean;
}) {
	return (
		<div className="flex items-center justify-between gap-3 py-2.5">
			<span className="min-w-0 text-sm leading-snug">{label}</span>
			{typeof value === "boolean" ? (
				<Badge
					className="shrink-0 whitespace-nowrap"
					variant={value ? "default" : "outline"}
				>
					{value ? "Aktif" : "Mati"}
				</Badge>
			) : (
				<span className="min-w-0 truncate text-right text-sm text-muted-foreground">
					{value || "-"}
				</span>
			)}
		</div>
	);
}

function SettingsCard({
	title,
	children,
}: {
	title: string;
	children: React.ReactNode;
}) {
	return (
		<Card>
			<CardHeader className="p-4 pb-2 sm:p-6 sm:pb-2">
				<CardTitle>{title}</CardTitle>
			</CardHeader>
			<CardContent className="flex flex-col p-4 pt-0 sm:p-6 sm:pt-0">
				{children}
			</CardContent>
		</Card>
	);
}

export function PengaturanSistemSection({
	data,
	tab,
}: {
	data: Dashboard;
	// umum: login/branding/email. payment: kartu Payment provider.
	tab?: KukerKeyPengaturanTab;
}) {
	const settings = data.systemSettings;
	if (!settings) {
		return (
			<div className="flex flex-col gap-4">
				<PartError message={data.errors.systemSettings} />
				<NotConnected
					title="Pengaturan Sistem"
					reason="Pengaturan belum terbaca dari Admin API."
				/>
			</div>
		);
	}
	return (
		<div className="flex flex-col gap-4">
			<p className="text-sm text-muted-foreground">
				Legacy, baca-saja. Pengaturan berlaku ada di adapter.
			</p>
			<div
				className={
					tab === "payment"
						? "grid max-w-3xl gap-4"
						: "grid gap-4 xl:grid-cols-2"
				}
			>
				{tab !== "payment" && (
					<SettingsCard title="Metode login">
						<SettingRow
							label="Email dan password"
							value={settings.auth.emailPassword}
						/>
						<Separator />
						<SettingRow label="Registrasi" value={settings.auth.registration} />
						<Separator />
						<SettingRow label="Login Google" value={settings.auth.google} />
						<Separator />
						<SettingRow
							label="Verifikasi email wajib"
							value={settings.auth.emailVerification}
						/>
						<Separator />
						<SettingRow
							label="Persetujuan admin"
							value={settings.auth.adminApproval}
						/>
						<Separator />
						<SettingRow
							label="Blokir email sekali pakai"
							value={settings.auth.blockDisposable}
						/>
						<Separator />
						<SettingRow
							label="Domain diblokir"
							value={`${fmtNum(settings.auth.blockedDomains)} domain`}
						/>
						<Separator />
						<SettingRow label="Turnstile" value={settings.auth.turnstile} />
					</SettingsCard>
				)}
				{tab !== "umum" && (
					<SettingsCard title="Payment provider">
						<SettingRow label="Aktif" value={settings.payment.enabled} />
						<Separator />
						<SettingRow label="Provider" value={settings.payment.provider} />
						<Separator />
						<SettingRow label="Metode" value={settings.payment.method} />
						<Separator />
						<SettingRow
							label="Lingkungan"
							value={settings.payment.environment}
						/>
						<Separator />
						<SettingRow
							label="Kurs USD ke IDR"
							value={fmtIdr(settings.payment.idrPerUsd)}
						/>
						<Separator />
						<SettingRow
							label="Top up minimum"
							value={fmtIdr(settings.payment.minTopupIdr)}
						/>
						<Separator />
						<SettingRow
							label="Top up maksimum"
							value={fmtIdr(settings.payment.maxTopupIdr)}
						/>
						<Separator />
						<SettingRow
							label="Webhook live"
							value={settings.payment.liveWebhookUrl}
						/>
						<Separator />
						<SettingRow label="Key live" value={settings.payment.liveKeyHint} />
						<Separator />
						<SettingRow
							label="Key sandbox"
							value={settings.payment.sandboxKeyHint}
						/>
					</SettingsCard>
				)}
				{tab !== "payment" && (
					<>
						<SettingsCard title="Umum dan branding">
							<SettingRow
								label="Nama situs"
								value={settings.branding.siteName}
							/>
							<Separator />
							<SettingRow label="Judul" value={settings.branding.siteTitle} />
							<Separator />
							<SettingRow label="URL situs" value={settings.branding.siteUrl} />
							<Separator />
							<SettingRow
								label="Zona waktu"
								value={settings.branding.timezone}
							/>
							<Separator />
							<SettingRow label="Bahasa" value={settings.branding.language} />
							<Separator />
							<SettingRow label="AI base URL" value={settings.ai.baseUrl} />
							<Separator />
							<SettingRow label="AI key" value={settings.ai.keyHint} />
							<Separator />
							<SettingRow
								label="Peringatan saldo rendah"
								value={settings.ai.lowBalanceAlert}
							/>
						</SettingsCard>
						<SettingsCard title="Email, support, headless">
							<SettingRow label="Email aktif" value={settings.email.enabled} />
							<Separator />
							<SettingRow label="Pengirim" value={settings.email.senderEmail} />
							<Separator />
							<SettingRow
								label="SMTP"
								value={`${settings.email.smtpHost}:${settings.email.smtpPort}`}
							/>
							<Separator />
							<SettingRow
								label="Template email"
								value={`${fmtNum(settings.email.templates.length)} template`}
							/>
							<Separator />
							<SettingRow
								label="Email support"
								value={settings.support.email}
							/>
							<Separator />
							<SettingRow
								label="WhatsApp support"
								value={settings.support.whatsapp}
							/>
							<Separator />
							<SettingRow
								label="Tiket support"
								value={settings.support.ticketsEnabled}
							/>
							<Separator />
							<SettingRow
								label="Headless, frontend mati"
								value={settings.headless.disableFrontend}
							/>
							<Separator />
							<SettingRow
								label="Host saat ini"
								value={settings.headless.currentHost}
							/>
						</SettingsCard>
					</>
				)}
			</div>
		</div>
	);
}

export function CopyBlock({ text }: { text: string }) {
	const [copied, setCopied] = useState(false);
	return (
		<div className="relative">
			<pre className="overflow-x-auto rounded-md bg-muted p-3 text-xs leading-5">
				{text}
			</pre>
			<Button
				size="sm"
				variant="outline"
				className="absolute right-2 top-2"
				onClick={async () => {
					await navigator.clipboard.writeText(text).catch(() => undefined);
					setCopied(true);
					setTimeout(() => setCopied(false), 1500);
				}}
			>
				{copied ? "Tersalin" : "Salin"}
			</Button>
		</div>
	);
}
