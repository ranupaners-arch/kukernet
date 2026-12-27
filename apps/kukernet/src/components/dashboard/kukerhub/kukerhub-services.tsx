import { useState } from "react";
import { toast } from "sonner";
import {
	KukerPagination,
	KukerSearch,
	paginate,
} from "~/components/dashboard/kuker-shared-ui";
import { Button } from "~/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Progress } from "~/components/ui/progress";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "~/components/ui/table";
import { fmtDateOnly, fmtGb, fmtNum, fmtPeriod } from "~/lib/kuker-format";
import { api } from "~/utils/api";
import {
	type AskConfirm,
	customerNameOf,
	Empty,
	type KukerHubDash,
	type KukerHubSummary,
	planNameOf,
	StatusBadge,
	serviceLabelOf,
	useKukerHubOpts,
} from "./kukerhub-shared";

export function LayananSection({
	d,
	s,
	askConfirm,
}: {
	d: KukerHubDash;
	s: KukerHubSummary;
	askConfirm: AskConfirm;
}) {
	const utils = api.useUtils();
	const opts = useKukerHubOpts();
	const serviceStatus = api.kukerhub.serviceStatus.useMutation(
		opts("Status layanan diperbarui."),
	);
	const [provisionMsg, setProvisionMsg] = useState<Record<string, string>>({});
	const [query, setQuery] = useState("");
	const [statusFilter, setStatusFilter] = useState("semua");
	const [page, setPage] = useState(1);
	const filteredServices = d.services.filter((x) => {
		const q = query.trim().toLowerCase();
		const matchesQuery =
			!q ||
			`${x.label} ${customerNameOf(d, x.customerId)} ${planNameOf(d, x.planId)}`
				.toLowerCase()
				.includes(q);
		return (
			matchesQuery && (statusFilter === "semua" || x.status === statusFilter)
		);
	});
	const servicePage = paginate(filteredServices, page, 20);
	const serviceProvision = api.kukerhub.serviceProvision.useMutation({
		onSuccess: (result, variables) => {
			utils.kukerhub.dashboard.invalidate();
			setProvisionMsg((m) => ({ ...m, [variables.id]: result.note }));
			if (result.ok) toast.success(result.note);
			else toast.error(result.note);
		},
		onError: (error, variables) => {
			setProvisionMsg((m) => ({ ...m, [variables.id]: error.message }));
			toast.error(error.message);
		},
	});
	return (
		<Card>
			<CardHeader>
				<CardTitle>Layanan ({fmtNum(d.services.length)})</CardTitle>
				<CardDescription>
					Status layanan adalah catatan langganan; container adalah mesin yang
					berjalan. Keduanya bisa berbeda. {s.provisioning.health.note}
				</CardDescription>
				<div className="mt-2 flex flex-wrap gap-2">
					<KukerSearch
						value={query}
						onChange={(v) => {
							setQuery(v);
							setPage(1);
						}}
						placeholder="Cari layanan, pelanggan, atau paket"
						label="Cari layanan"
					/>
					<select
						aria-label="Filter status layanan"
						className="h-11 rounded-lg border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 sm:h-10"
						value={statusFilter}
						onChange={(e) => {
							setStatusFilter(e.target.value);
							setPage(1);
						}}
					>
						<option value="semua">Semua status</option>
						<option value="active">Aktif</option>
						<option value="suspended">Ditangguhkan</option>
						<option value="stopped">Berhenti</option>
						<option value="pending">Menunggu pembayaran</option>
					</select>
				</div>
			</CardHeader>
			<CardContent>
				{filteredServices.length === 0 ? (
					<Empty
						text={
							query || statusFilter !== "semua"
								? "Tidak ada layanan cocok dengan pencarian/filter."
								: "Belum ada layanan."
						}
					/>
				) : (
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Layanan</TableHead>
								<TableHead className="hidden md:table-cell">
									Pelanggan
								</TableHead>
								<TableHead>Status</TableHead>
								<TableHead>Container</TableHead>
								<TableHead>Aksi</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{servicePage.rows.map((x) => (
								<TableRow key={x.id}>
									<TableCell className="max-w-56 whitespace-normal">
										<span
											className="block truncate font-medium"
											title={x.label}
										>
											{x.label}
										</span>
										<span className="block truncate text-xs text-muted-foreground">
											{planNameOf(d, x.planId)} · {fmtDateOnly(x.startDate)}{" "}
											sampai {fmtDateOnly(x.dueDate)}
										</span>
										<span className="block truncate text-xs text-muted-foreground md:hidden">
											{customerNameOf(d, x.customerId)}
										</span>
									</TableCell>
									<TableCell className="hidden max-w-44 truncate md:table-cell">
										{customerNameOf(d, x.customerId)}
									</TableCell>
									<TableCell>
										<StatusBadge status={x.status} />
									</TableCell>
									<TableCell>
										<StatusBadge status={x.provisionStatus} />
									</TableCell>
									<TableCell className="min-w-64 whitespace-normal">
										{provisionMsg[x.id] || x.provisionNote ? (
											<p className="mt-1 text-xs text-muted-foreground">
												{provisionMsg[x.id] ?? x.provisionNote}
											</p>
										) : null}
										<div className="mt-2 flex flex-wrap gap-2">
											{!x.provisionRef || x.provisionStatus === "terminated" ? (
												<Button
													size="sm"
													disabled={serviceProvision.isPending}
													onClick={() =>
														askConfirm({
															title: `Buat container untuk ${x.label}?`,
															description:
																"Container layanan dibuat di server KukerNet.",
															actionLabel: "Buat container",
															onConfirm: () =>
																serviceProvision.mutateAsync({
																	id: x.id,
																	action: "create",
																}),
														})
													}
												>
													Buat container
												</Button>
											) : (
												<>
													{x.provisionStatus === "suspended" ? (
														<Button
															size="sm"
															disabled={serviceProvision.isPending}
															onClick={() =>
																askConfirm({
																	title: `Jalankan lagi container ${x.label}?`,
																	description:
																		"Container yang ditangguhkan dijalankan lagi.",
																	actionLabel: "Jalankan lagi",
																	onConfirm: () =>
																		serviceProvision.mutateAsync({
																			id: x.id,
																			action: "unsuspend",
																		}),
																})
															}
														>
															Jalankan lagi
														</Button>
													) : (
														<Button
															size="sm"
															variant="outline"
															disabled={serviceProvision.isPending}
															onClick={() =>
																askConfirm({
																	title: `Tangguhkan container ${x.label}?`,
																	description:
																		"Container berhenti berjalan sampai dijalankan lagi. Data tetap.",
																	actionLabel: "Tangguhkan container",
																	destructive: true,
																	onConfirm: () =>
																		serviceProvision.mutateAsync({
																			id: x.id,
																			action: "suspend",
																		}),
																})
															}
														>
															Tangguhkan container
														</Button>
													)}
													<Button
														size="sm"
														variant="outline"
														disabled={serviceProvision.isPending}
														onClick={() =>
															askConfirm({
																title: `Hapus container ${x.label}?`,
																description:
																	"Container dihapus. Catatan layanan, tagihan, dan pemakaian tetap.",
																actionLabel: "Hapus container",
																destructive: true,
																onConfirm: () =>
																	serviceProvision.mutateAsync({
																		id: x.id,
																		action: "terminate",
																	}),
															})
														}
													>
														Hapus container
													</Button>
												</>
											)}
											{(["active", "suspended", "stopped"] as const).map(
												(st) => (
													<Button
														key={st}
														size="sm"
														variant={x.status === st ? "secondary" : "outline"}
														aria-pressed={x.status === st}
														disabled={serviceStatus.isPending}
														onClick={() => {
															if (x.status === st) return;
															const label =
																st === "active"
																	? "Aktif"
																	: st === "suspended"
																		? "Ditangguhkan"
																		: "Berhenti";
															askConfirm({
																title: `Ubah status layanan ${x.label} menjadi ${label}?`,
																description:
																	"Ini mengubah catatan langganan, bukan container. Container diatur lewat tombol container.",
																actionLabel: `Jadikan ${label}`,
																destructive: st !== "active",
																onConfirm: () =>
																	serviceStatus.mutateAsync({
																		id: x.id,
																		status: st,
																	}),
															});
														}}
													>
														{st === "active"
															? "Aktif"
															: st === "suspended"
																? "Ditangguhkan"
																: "Berhenti"}
													</Button>
												),
											)}
										</div>
									</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				)}
				<KukerPagination
					page={servicePage.page}
					total={filteredServices.length}
					pageSize={20}
					onPage={setPage}
				/>
			</CardContent>
		</Card>
	);
}

export function DomainSection({ d }: { d: KukerHubDash }) {
	const [query, setQuery] = useState("");
	const [page, setPage] = useState(1);
	const filteredDomains = d.domains.filter((x) =>
		x.domain.toLowerCase().includes(query.trim().toLowerCase()),
	);
	const domainPage = paginate(filteredDomains, page, 20);
	const [result, setResult] = useState<{
		domain: string;
		available: boolean;
		registrar: string | null;
		expiresAt: string | null;
		status: string[];
		note: string;
		checkedAt: string;
	} | null>(null);
	const [error, setError] = useState("");
	const domainCheck = api.kukerhub.domainCheck.useMutation({
		onSuccess: (r) => {
			setResult(r);
			setError("");
		},
		onError: (e) => {
			setResult(null);
			setError(e.message);
		},
	});
	const domainCheckSaved = api.kukerhub.domainCheckSaved.useMutation({
		onSuccess: (r) => {
			setResult(r.result);
			setError("");
		},
		onError: (e) => toast.error(e.message),
	});
	return (
		<div className="flex flex-col gap-4">
			<Card>
				<CardHeader>
					<CardTitle>Cek domain</CardTitle>
					<CardDescription>
						Pembelian domain belum tersambung. Domain tercatat hanya untuk
						dilihat di sini; pelanggan mengubahnya di dashboard KukerHub.
					</CardDescription>
				</CardHeader>
				<CardContent className="flex flex-col gap-3">
					<form
						className="flex flex-wrap gap-2"
						onSubmit={(e) => {
							e.preventDefault();
							const domain = String(
								new FormData(e.currentTarget).get("domain") ?? "",
							).trim();
							if (domain) domainCheck.mutate({ domain });
						}}
					>
						<Input
							id="cek-domain"
							name="domain"
							type="text"
							inputMode="url"
							autoComplete="off"
							required
							className="min-w-0 flex-1"
							placeholder="namatoko.com"
							aria-label="Domain yang dicek"
						/>
						<Button type="submit" disabled={domainCheck.isPending}>
							{domainCheck.isPending ? "Mengecek..." : "Cek"}
						</Button>
					</form>
					{error ? (
						<p className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
							{error}
						</p>
					) : null}
					{result ? (
						<div
							className={
								result.available
									? "rounded-md border border-emerald-600/50 bg-emerald-600/10 p-3 text-sm"
									: "rounded-md border bg-muted/50 p-3 text-sm"
							}
						>
							<p className="font-semibold">
								{result.domain} ·{" "}
								{result.available ? "Tersedia" : "Sudah terdaftar"}
							</p>
							<p className="mt-1 text-muted-foreground">
								{result.registrar ? `Registrar: ${result.registrar}. ` : ""}
								{result.expiresAt
									? `Kedaluwarsa ${fmtDateOnly(result.expiresAt)}. `
									: ""}
								{result.status.length > 0
									? `Status RDAP: ${result.status.join(", ")}. `
									: ""}
								{result.note}
							</p>
							<p className="mt-1 text-xs text-muted-foreground">
								RDAP · {fmtDateOnly(result.checkedAt)}
							</p>
						</div>
					) : null}
				</CardContent>
			</Card>
			<Card>
				<CardHeader>
					<CardTitle>Domain ({fmtNum(d.domains.length)})</CardTitle>
					<KukerSearch
						value={query}
						onChange={(v) => {
							setQuery(v);
							setPage(1);
						}}
						placeholder="Cari domain"
						label="Cari domain"
						className="mt-2"
					/>
				</CardHeader>
				<CardContent>
					{filteredDomains.length === 0 ? (
						<Empty
							text={
								query
									? "Tidak ada domain cocok dengan pencarian."
									: "Belum ada domain tercatat."
							}
						/>
					) : (
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Domain</TableHead>
									<TableHead className="hidden md:table-cell">
										Layanan
									</TableHead>
									<TableHead className="hidden sm:table-cell">
										Kedaluwarsa
									</TableHead>
									<TableHead>Status</TableHead>
									<TableHead>Aksi</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{domainPage.rows.map((x) => (
									<TableRow key={x.id}>
										<TableCell className="max-w-52 whitespace-normal">
											<span
												className="block truncate font-medium"
												title={x.domain}
											>
												{x.domain}
											</span>
											<span className="block truncate text-xs text-muted-foreground">
												{serviceLabelOf(d, x.serviceId)}
												{x.registrar ? ` · registrar ${x.registrar}` : ""}
											</span>
										</TableCell>
										<TableCell className="hidden max-w-44 truncate md:table-cell">
											{serviceLabelOf(d, x.serviceId)}
										</TableCell>
										<TableCell className="hidden whitespace-nowrap sm:table-cell">
											{fmtDateOnly(x.expiresAt)}
										</TableCell>
										<TableCell>
											<StatusBadge status={x.status} />
										</TableCell>
										<TableCell>
											<Button
												size="sm"
												variant="outline"
												disabled={domainCheckSaved.isPending}
												onClick={() => domainCheckSaved.mutate({ id: x.id })}
											>
												Cek RDAP
											</Button>
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					)}
					<KukerPagination
						page={domainPage.page}
						total={filteredDomains.length}
						pageSize={20}
						onPage={setPage}
					/>
				</CardContent>
			</Card>
		</div>
	);
}

export function MeteringSection({ d }: { d: KukerHubDash }) {
	const opts = useKukerHubOpts();
	const collect = api.kukerhub.meteringCollect.useMutation(
		opts("Pemakaian diperbarui."),
	);
	const summaryByService = new Map(
		d.meteringSummary.map((summary) => [summary.serviceId, summary]),
	);
	return (
		<div className="flex flex-col gap-4">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<p className="text-sm text-muted-foreground">
					Pemakaian tercatat per layanan.
				</p>
				<Button
					size="sm"
					variant="outline"
					disabled={collect.isPending}
					onClick={() => collect.mutate()}
				>
					{collect.isPending ? "Mengambil..." : "Ambil pemakaian terbaru"}
				</Button>
			</div>
			{d.services.length === 0 ? (
				<Card>
					<CardContent className="p-4">
						<Empty text="Belum ada layanan." />
					</CardContent>
				</Card>
			) : (
				d.services.map((service) => {
					const summary = summaryByService.get(service.id);
					const rows = summary
						? ([
								[
									"Bandwidth",
									summary.bandwidth.used,
									summary.bandwidth.quota,
									"GB",
									summary.bandwidth.percent,
								],
								[
									"Penyimpanan",
									summary.storage.used,
									summary.storage.quota,
									"GB",
									summary.storage.percent,
								],
								[
									"CPU",
									summary.cpu.used,
									summary.cpu.quota,
									"%",
									summary.cpu.percent,
								],
							] as const)
						: [];
					return (
						<Card key={service.id}>
							<CardHeader>
								<CardTitle>{service.label}</CardTitle>
								<CardDescription>
									{summary?.latestPeriod
										? `Periode terakhir ${fmtPeriod(summary.latestPeriod)}`
										: "Belum ada catatan pemakaian."}
								</CardDescription>
							</CardHeader>
							<CardContent className="flex flex-col gap-3">
								{summary && summary.warnings.length > 0 ? (
									<p
										className={
											summary.level === "exceeded"
												? "rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive"
												: "rounded-md border border-amber-600/50 bg-amber-600/10 p-3 text-sm"
										}
									>
										{summary.warnings.join(" ")}
									</p>
								) : null}
								{rows.map(([label, used, quota, unit, percent]) => (
									<div key={label} className="flex flex-col gap-1">
										<div className="flex items-center justify-between gap-3 text-sm">
											<span>{label}</span>
											<span className="text-muted-foreground">
												{used}
												{unit}
												{quota > 0 ? ` dari ${quota}${unit}` : ""}
												{percent != null ? ` · ${percent}%` : ""}
											</span>
										</div>
										<Progress
											value={Math.min(100, percent ?? 0)}
											aria-label={`${label} ${service.label}: ${fmtGb(used)} ${unit}${quota > 0 ? ` dari ${fmtGb(quota)} ${unit}` : ""}`}
										/>
									</div>
								))}
							</CardContent>
						</Card>
					);
				})
			)}
			{d.metering.length > 0 ? (
				<Card>
					<CardHeader>
						<CardTitle>
							Catatan pemakaian ({fmtNum(d.metering.length)})
						</CardTitle>
					</CardHeader>
					<CardContent>
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Layanan</TableHead>
									<TableHead>Periode</TableHead>
									<TableHead className="text-right">Bandwidth</TableHead>
									<TableHead className="text-right">Penyimpanan</TableHead>
									<TableHead className="text-right">CPU</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{d.metering.map((m) => (
									<TableRow key={m.id}>
										<TableCell className="max-w-48 truncate font-medium">
											{serviceLabelOf(d, m.serviceId)}
										</TableCell>
										<TableCell className="whitespace-nowrap">
											{fmtPeriod(m.period)}
										</TableCell>
										<TableCell className="whitespace-nowrap text-right tabular-nums">
											{fmtGb(m.bandwidthGb)} GB
										</TableCell>
										<TableCell className="whitespace-nowrap text-right tabular-nums">
											{fmtGb(m.storageGb)} GB
										</TableCell>
										<TableCell className="whitespace-nowrap text-right tabular-nums">
											{fmtGb(m.cpuPercent)}%
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					</CardContent>
				</Card>
			) : null}
		</div>
	);
}
