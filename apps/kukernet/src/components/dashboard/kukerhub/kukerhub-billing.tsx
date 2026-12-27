import { Fragment, useState } from "react";
import { toast } from "sonner";
import {
	KukerPagination,
	KukerSearch,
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
import { Textarea } from "~/components/ui/textarea";

import { fmtDate, fmtDateOnly, fmtIdr, fmtNum } from "~/lib/kuker-format";
import { api } from "~/utils/api";
import {
	type AskConfirm,
	customerNameOf,
	Empty,
	Field,
	type KukerHubDash,
	type KukerHubSummary,
	StatusBadge,
	selectCls,
	serviceLabelOf,
	useKukerHubOpts,
} from "./kukerhub-shared";

export function TagihanSection({
	d,
	s,
	askConfirm,
}: {
	d: KukerHubDash;
	s: KukerHubSummary;
	askConfirm: AskConfirm;
}) {
	const opts = useKukerHubOpts();
	const invoiceCreate = api.kukerhub.invoiceCreate.useMutation(
		opts("Tagihan perpanjangan dibuat."),
	);
	const invoiceStatus = api.kukerhub.invoiceStatus.useMutation(
		opts("Tagihan ditandai lunas."),
	);
	const [query, setQuery] = useState("");
	const [page, setPage] = useState(1);
	const [serviceId, setServiceId] = useState("");
	const [months, setMonths] = useState(1);
	const filteredInvoices = d.invoices.filter((x) => {
		const q = query.trim().toLowerCase();
		return (
			!q ||
			`${serviceLabelOf(d, x.serviceId)} ${x.customerEmail ?? ""} ${x.id} ${x.paymentOrderId ?? ""}`
				.toLowerCase()
				.includes(q)
		);
	});
	const invoicePage = paginate(filteredInvoices, page, 20);
	const selectedService =
		d.services.find((x) => x.id === serviceId) ?? d.services[0];
	const selectedPlan = selectedService
		? d.plans.find((pl) => pl.id === selectedService.planId)
		: undefined;
	return (
		<div className="grid gap-4 lg:grid-cols-[1fr_320px]">
			<Card>
				<CardHeader>
					<CardTitle>Tagihan ({fmtNum(d.invoices.length)})</CardTitle>
					<CardDescription>
						{s.payment.configured
							? s.payment.environment === "sandbox"
								? "QRIS sandbox (uji, tanpa uang asli) tersambung."
								: "QRIS live tersambung."
							: "QRIS belum dikonfigurasi, pembayaran manual. Isi kunci di tab QRIS."}
					</CardDescription>
					<KukerSearch
						value={query}
						onChange={(v) => {
							setQuery(v);
							setPage(1);
						}}
						placeholder="Cari layanan, pelanggan, atau nomor tagihan"
						label="Cari tagihan"
						className="mt-2"
					/>
				</CardHeader>
				<CardContent>
					{filteredInvoices.length === 0 ? (
						<Empty
							text={
								query
									? "Tidak ada tagihan cocok dengan pencarian."
									: "Belum ada tagihan."
							}
						/>
					) : (
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Layanan</TableHead>
									<TableHead className="text-right">Jumlah</TableHead>
									<TableHead className="hidden sm:table-cell">
										Jatuh tempo
									</TableHead>
									<TableHead>Status</TableHead>
									<TableHead>Aksi</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{invoicePage.rows.map((x) => (
									<TableRow key={x.id}>
										<TableCell className="max-w-52 whitespace-normal">
											<span className="block truncate font-medium">
												{serviceLabelOf(d, x.serviceId)}
											</span>
											<span className="block truncate text-xs text-muted-foreground">
												{x.customerEmail ?? ""}
												{x.paymentStatus
													? ` · QRIS ${x.paymentStatus === "pending" ? "menunggu pembayaran" : x.paymentStatus}`
													: ""}
											</span>
											{x.paymentLinkUrl ? (
												<a
													href={x.paymentLinkUrl}
													target="_blank"
													rel="noreferrer"
													className="block truncate text-xs text-primary underline"
													title={x.paymentLinkUrl}
												>
													Tautan pembayaran
												</a>
											) : null}
										</TableCell>
										<TableCell className="whitespace-nowrap text-right font-medium tabular-nums">
											{fmtIdr(x.amountRupiah)}
										</TableCell>
										<TableCell className="hidden whitespace-nowrap sm:table-cell">
											{fmtDateOnly(x.dueDate)}
											{x.paidAt ? (
												<span className="block text-xs text-muted-foreground">
													lunas {fmtDateOnly(x.paidAt)}
												</span>
											) : null}
										</TableCell>
										<TableCell>
											<StatusBadge status={x.status} />
										</TableCell>
										<TableCell>
											{x.status !== "paid" ? (
												<Button
													size="sm"
													variant="outline"
													disabled={invoiceStatus.isPending}
													onClick={() =>
														askConfirm({
															title: "Tandai tagihan lunas?",
															description: `${fmtIdr(x.amountRupiah)} untuk ${serviceLabelOf(d, x.serviceId)}. Layanan diperpanjang dan provisioning dijalankan.`,
															actionLabel: "Tandai lunas",
															onConfirm: () =>
																invoiceStatus.mutate({
																	id: x.id,
																	status: "paid",
																}),
														})
													}
												>
													Tandai lunas
												</Button>
											) : null}
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					)}
					<KukerPagination
						page={invoicePage.page}
						total={filteredInvoices.length}
						pageSize={20}
						onPage={setPage}
					/>
				</CardContent>
			</Card>
			<Card>
				<CardHeader>
					<CardTitle>Perpanjangan</CardTitle>
				</CardHeader>
				<CardContent>
					<form
						className="flex flex-col gap-3"
						onSubmit={(e) => {
							e.preventDefault();
							if (!selectedService) return;
							invoiceCreate.mutate(
								{ serviceId: selectedService.id, months },
								{
									onSuccess: () => {
										setMonths(1);
										e.currentTarget.reset();
									},
								},
							);
						}}
					>
						<Field label="Layanan" required>
							<select
								id="perpanjangan-layanan"
								name="serviceId"
								required
								className={selectCls}
								value={selectedService?.id ?? ""}
								onChange={(e) => setServiceId(e.target.value)}
							>
								{d.services.map((x) => (
									<option key={x.id} value={x.id}>
										{x.label} · {customerNameOf(d, x.customerId)}
									</option>
								))}
							</select>
						</Field>
						<Field label="Bulan" required>
							<Input
								name="months"
								type="number"
								required
								min={1}
								max={24}
								value={months}
								onChange={(e) =>
									setMonths(
										Math.max(1, Math.min(24, Number(e.target.value) || 1)),
									)
								}
								onInvalid={(e) =>
									e.currentTarget.setCustomValidity(
										"Isi jumlah bulan 1 sampai 24.",
									)
								}
								onInput={(e) => e.currentTarget.setCustomValidity("")}
							/>
						</Field>
						{selectedPlan ? (
							<p className="text-sm text-muted-foreground">
								Total: {fmtIdr(selectedPlan.priceRupiah)} x {months} bulan ={" "}
								<span className="font-medium text-foreground">
									{fmtIdr(selectedPlan.priceRupiah * months)}
								</span>
							</p>
						) : null}
						<Button
							type="submit"
							disabled={invoiceCreate.isPending || d.services.length === 0}
						>
							Buat tagihan
						</Button>
						{d.services.length === 0 ? (
							<p className="text-xs text-muted-foreground">
								Belum ada layanan.
							</p>
						) : null}
					</form>
				</CardContent>
			</Card>
		</div>
	);
}

export function SupportSection({
	d,
	askConfirm,
}: {
	d: KukerHubDash;
	askConfirm: AskConfirm;
}) {
	const opts = useKukerHubOpts();
	const ticketStatus = api.kukerhub.ticketStatus.useMutation(
		opts("Status tiket diperbarui."),
	);
	const ticketReply = api.kukerhub.ticketUpdate.useMutation(
		opts("Balasan terkirim."),
	);
	const [replying, setReplying] = useState<string | null>(null);
	const [query, setQuery] = useState("");
	const [page, setPage] = useState(1);
	const filteredTickets = d.tickets.filter((t) => {
		const q = query.trim().toLowerCase();
		return (
			!q ||
			`${t.subject} ${customerNameOf(d, t.customerId)} ${t.customerEmail ?? ""}`
				.toLowerCase()
				.includes(q)
		);
	});
	const ticketPage = paginate(filteredTickets, page, 20);
	return (
		<Card>
			<CardHeader>
				<CardTitle>Tiket ({fmtNum(d.tickets.length)})</CardTitle>
				<KukerSearch
					value={query}
					onChange={(v) => {
						setQuery(v);
						setPage(1);
					}}
					placeholder="Cari subjek atau pelanggan"
					label="Cari tiket"
					className="mt-2"
				/>
			</CardHeader>
			<CardContent>
				{filteredTickets.length === 0 ? (
					<Empty
						text={
							query
								? "Tidak ada tiket cocok dengan pencarian."
								: "Belum ada tiket."
						}
					/>
				) : (
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Subjek</TableHead>
								<TableHead className="hidden md:table-cell">
									Pelanggan
								</TableHead>
								<TableHead className="hidden sm:table-cell">Dibuat</TableHead>
								<TableHead>Status</TableHead>
								<TableHead>Aksi</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{ticketPage.rows.map((t) => (
								<Fragment key={t.id}>
									<TableRow>
										<TableCell className="max-w-64 whitespace-normal">
											<span
												className="block truncate font-medium"
												title={t.subject}
											>
												{t.subject}
											</span>
											<span className="block truncate text-xs text-muted-foreground md:hidden">
												{customerNameOf(d, t.customerId)}
											</span>
										</TableCell>
										<TableCell className="hidden max-w-44 truncate md:table-cell">
											{customerNameOf(d, t.customerId)}
										</TableCell>
										<TableCell className="hidden whitespace-nowrap sm:table-cell">
											{fmtDateOnly(t.createdAt)}
										</TableCell>
										<TableCell>
											<StatusBadge status={t.status} />
										</TableCell>
										<TableCell>
											<Button
												size="sm"
												variant="outline"
												aria-expanded={replying === t.id}
												onClick={() =>
													setReplying(replying === t.id ? null : t.id)
												}
											>
												{replying === t.id ? "Tutup" : "Lihat & balas"}
											</Button>
										</TableCell>
									</TableRow>
									{replying === t.id ? (
										<TableRow key={`${t.id}-detail`}>
											<TableCell
												colSpan={5}
												className="whitespace-normal bg-muted/30"
											>
												<div className="flex flex-col gap-3 py-1">
													<ol
														className="flex flex-col gap-2"
														aria-label="Riwayat percakapan tiket"
													>
														{(t.messages ?? []).length === 0 ? (
															<li className="text-sm text-muted-foreground">
																{t.body || "Belum ada pesan."}
															</li>
														) : (
															t.messages.map((m) => (
																<li
																	key={m.id}
																	className={`max-w-[85%] rounded-lg border p-3 text-sm ${m.author === "admin" ? "self-end bg-primary/5" : "self-start bg-background"}`}
																>
																	<p className="mb-1 text-xs font-medium text-muted-foreground">
																		{m.author === "admin"
																			? "Tim KukerHub"
																			: customerNameOf(d, t.customerId)}{" "}
																		· {fmtDate(m.createdAt)}
																	</p>
																	<p className="whitespace-pre-wrap break-words">
																		{m.body}
																	</p>
																</li>
															))
														)}
													</ol>
													<div className="mt-2 flex flex-wrap gap-2">
														{(["open", "answered", "closed"] as const).map(
															(st) => (
																<Button
																	key={st}
																	size="sm"
																	variant={
																		t.status === st ? "secondary" : "outline"
																	}
																	aria-pressed={t.status === st}
																	disabled={ticketStatus.isPending}
																	onClick={() => {
																		if (t.status === st) return;
																		const label =
																			st === "open"
																				? "Terbuka"
																				: st === "answered"
																					? "Dijawab"
																					: "Selesai";
																		askConfirm({
																			title: `Ubah status tiket menjadi ${label}?`,
																			description: t.subject,
																			actionLabel: `Jadikan ${label}`,
																			destructive: st === "closed",
																			onConfirm: () =>
																				ticketStatus.mutateAsync({
																					id: t.id,
																					status: st,
																				}),
																		});
																	}}
																>
																	{st === "open"
																		? "Terbuka"
																		: st === "answered"
																			? "Dijawab"
																			: "Selesai"}
																</Button>
															),
														)}
													</div>
													{replying === t.id ? (
														<form
															className="mt-3 flex flex-col gap-2"
															onSubmit={(e) => {
																e.preventDefault();
																const body = String(
																	new FormData(e.currentTarget).get("body") ??
																		"",
																).trim();
																if (!body) return;
																ticketReply.mutate(
																	{ id: t.id, body, status: "answered" },
																	{ onSuccess: () => setReplying(null) },
																);
															}}
														>
															<Textarea
																name="body"
																required
																rows={3}
																placeholder="Balasan untuk pelanggan"
																aria-label={`Balasan tiket ${t.subject}`}
															/>
															<div>
																<Button
																	type="submit"
																	size="sm"
																	disabled={ticketReply.isPending}
																>
																	Kirim balasan
																</Button>
															</div>
														</form>
													) : null}
												</div>
											</TableCell>
										</TableRow>
									) : null}
								</Fragment>
							))}
						</TableBody>
					</Table>
				)}
				<KukerPagination
					page={ticketPage.page}
					total={filteredTickets.length}
					pageSize={20}
					onPage={setPage}
				/>
			</CardContent>
		</Card>
	);
}

export function PengaturanSection({
	d,
	s,
	askConfirm,
}: {
	d: KukerHubDash;
	s: KukerHubSummary;
	askConfirm: AskConfirm;
}) {
	const utils = api.useUtils();
	const [msg, setMsg] = useState("");
	const [env, setEnv] = useState(s.payment.environment);
	const save = api.kukerhub.paymentConfigSave.useMutation({
		onSuccess: () => {
			utils.kukerhub.summary.invalidate();
			setMsg("");
			toast.success("Konfigurasi QRIS tersimpan.");
		},
		onError: (e) => {
			setMsg(e.message);
		},
	});
	const remove = api.kukerhub.paymentConfigDelete.useMutation({
		onSuccess: () => {
			utils.kukerhub.summary.invalidate();
			setMsg("");
			toast.success("Konfigurasi QRIS dihapus.");
		},
		onError: (e) => {
			setMsg(e.message);
		},
	});
	const rows: Array<[string, boolean, string]> = [
		[
			"Paymenter (panel tagihan lama)",
			s.paymenterConfigured,
			"Belum dipakai; tagihan berjalan lewat QRIS dan saldo.",
		],
		[
			"QRIS",
			s.sumopodQrisConfigured,
			`${s.payment.environment} · secret ${s.payment.webhookSecretConfigured ? "terisi" : "belum diisi"} · token ${s.payment.webhookTokenConfigured ? "terisi" : "belum diisi"}${s.payment.configured ? "" : " · isi kunci di form ini"}`,
		],
		[
			"Pembuatan container",
			s.provisioning.health.connected,
			s.provisioning.health.note,
		],
		["Cek domain RDAP", s.rdapCheckConnected, ""],
		["Pembelian domain", s.domainPurchaseConnected, "Belum tersambung."],
	];
	return (
		<div className="grid gap-4 lg:grid-cols-[380px_1fr]">
			<Card>
				<CardHeader>
					<CardTitle>QRIS</CardTitle>
					<CardDescription>Kosongkan kolom = nilai lama.</CardDescription>
				</CardHeader>
				<CardContent>
					<form
						className="flex flex-col gap-3"
						onSubmit={(e) => {
							e.preventDefault();
							const form = new FormData(e.currentTarget);
							save.mutate(
								{
									environment: env === "live" ? "live" : "sandbox",
									apiKey: String(form.get("apiKey") ?? "") || undefined,
									webhookSigningSecret:
										String(form.get("webhookSigningSecret") ?? "") || undefined,
								},
								{ onSuccess: () => e.currentTarget.reset() },
							);
						}}
					>
						<p className="text-sm text-muted-foreground">
							Status:{" "}
							{s.payment.configured
								? `terisi (${s.payment.apiKeyMasked ?? "••••"})`
								: "belum diisi"}{" "}
							· webhook secret:{" "}
							{s.payment.webhookSecretConfigured
								? `terisi (${s.payment.webhookSecretMasked ?? "••••"})`
								: "belum diisi"}{" "}
							· sumber:{" "}
							{s.payment.source === "database"
								? "form ini"
								: s.payment.source === "env"
									? "pengaturan server"
									: "belum ada"}
						</p>
						<Field label="Lingkungan">
							<select
								className={selectCls}
								value={env}
								onChange={(e) =>
									setEnv(e.target.value === "live" ? "live" : "sandbox")
								}
							>
								<option value="sandbox">Sandbox (uji, tanpa uang asli)</option>
								<option value="live">Live (uang asli)</option>
							</select>
						</Field>
						{env === "live" ? (
							<p className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
								Live = uang asli. Pastikan kunci live dan webhook ke
								/api/webhooks/sumopod.
							</p>
						) : null}
						<Field label="Kunci API QRIS">
							<Input
								name="apiKey"
								type="password"
								enablePasswordGenerator={false}
								autoComplete="off"
								aria-label="Kunci API QRIS"
								placeholder={
									s.payment.configured
										? "Sudah terisi, isi untuk mengganti"
										: "Tempel kunci API sandbox"
								}
							/>
						</Field>
						<Field label="Rahasia tanda tangan webhook">
							<Input
								name="webhookSigningSecret"
								type="password"
								enablePasswordGenerator={false}
								autoComplete="off"
								aria-label="Rahasia tanda tangan webhook"
								placeholder={
									s.payment.webhookSecretConfigured
										? "Sudah terisi, isi untuk mengganti"
										: "Tempel whsec_..."
								}
							/>
						</Field>
						<div className="flex flex-wrap gap-2">
							<Button type="submit" disabled={save.isPending}>
								Simpan konfigurasi
							</Button>
							<Button
								type="button"
								variant="outline"
								disabled={remove.isPending || !s.payment.configured}
								onClick={() =>
									askConfirm({
										title: "Hapus konfigurasi QRIS?",
										description:
											"Nilai kunci tidak bisa dilihat lagi. QRIS mati sampai kunci ditempel ulang.",
										actionLabel: "Hapus konfigurasi",
										destructive: true,
										onConfirm: () => remove.mutateAsync(),
									})
								}
							>
								Hapus konfigurasi
							</Button>
						</div>
						{msg ? (
							<p className="text-sm text-muted-foreground">{msg}</p>
						) : null}
					</form>
				</CardContent>
			</Card>
			<Card>
				<CardHeader>
					<CardTitle>Status</CardTitle>
				</CardHeader>
				<CardContent>
					{rows.map(([label, ready, note], i) => (
						<div key={label}>
							{i > 0 ? <Separator /> : null}
							<div className="flex items-center justify-between gap-3 py-3">
								<div className="min-w-0">
									<p className="text-sm font-medium">{label}</p>
									{note ? (
										<p className="text-xs text-muted-foreground">{note}</p>
									) : null}
								</div>
								<Badge
									variant={ready ? "green" : "yellow"}
									className="shrink-0 whitespace-nowrap"
								>
									{ready ? "Tersambung" : "Belum diset"}
								</Badge>
							</div>
						</div>
					))}
				</CardContent>
			</Card>
			<Card className="lg:col-span-2">
				<CardHeader>
					<CardTitle>Keamanan</CardTitle>
				</CardHeader>
				<CardContent>
					{Object.keys(d.abuseCounts).length > 0 ? (
						<p className="mb-2 text-sm text-muted-foreground">
							{Object.entries(d.abuseCounts)
								.map(([kind, count]) => `${kind}: ${count}`)
								.join(" · ")}
						</p>
					) : null}
					{d.abuseLogs.length === 0 ? (
						<Empty text="Belum ada percobaan serangan tercatat." />
					) : (
						d.abuseLogs.slice(0, 15).map((log) => (
							<div
								key={log.id}
								className="flex flex-wrap items-center justify-between gap-2 border-b py-2.5 last:border-0"
							>
								<div className="min-w-0">
									<p className="truncate text-sm font-medium">
										{log.kind} · {log.method ?? "-"} {log.path ?? ""}
									</p>
									<p className="truncate text-xs text-muted-foreground">
										IP {log.ip ?? "-"} · {fmtDate(log.createdAt)}
										{log.detail ? ` · ${log.detail}` : ""}
									</p>
								</div>
								<Badge variant="outline" className="shrink-0">
									{log.kind === "honeypot" ? "Jebakan bot" : "Ditolak"}
								</Badge>
							</div>
						))
					)}
				</CardContent>
			</Card>
		</div>
	);
}
