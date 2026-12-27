import { useState } from "react";
import { toast } from "sonner";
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
import { Textarea } from "~/components/ui/textarea";
import { fmtDateOnly, fmtIdr } from "~/lib/kuker-format";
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
	return (
		<div className="grid gap-4 lg:grid-cols-[1fr_320px]">
			<Card>
				<CardHeader>
					<CardTitle>Tagihan ({d.invoices.length})</CardTitle>
					<CardDescription>
						{s.payment.configured
							? `QRIS ${s.payment.environment} tersambung.`
							: "QRIS belum dikonfigurasi, pembayaran manual. Isi kunci di tab QRIS."}
					</CardDescription>
				</CardHeader>
				<CardContent>
					{d.invoices.length === 0 ? (
						<Empty text="Belum ada tagihan." />
					) : (
						d.invoices.map((x) => (
							<div key={x.id} className="border-b py-3 last:border-0">
								<div className="flex flex-wrap items-center justify-between gap-2">
									<div className="min-w-0">
										<p className="truncate text-sm font-medium">
											{serviceLabelOf(d, x.serviceId)} ·{" "}
											{fmtIdr(x.amountRupiah)}
										</p>
										<p className="truncate text-xs text-muted-foreground">
											Jatuh tempo {fmtDateOnly(x.dueDate)}
											{x.paidAt ? ` · lunas ${fmtDateOnly(x.paidAt)}` : ""}
											{x.notes ? ` · ${x.notes}` : ""}
											{x.paymentStatus ? ` · QRIS ${x.paymentStatus}` : ""}
										</p>
										{x.paymentLinkUrl ? (
											<a
												href={x.paymentLinkUrl}
												target="_blank"
												rel="noreferrer"
												className="block truncate text-xs text-primary underline"
											>
												{x.paymentLinkUrl}
											</a>
										) : null}
									</div>
									<StatusBadge status={x.status} />
								</div>
								{x.status !== "paid" ? (
									<div className="mt-2 flex flex-wrap gap-2">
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
														invoiceStatus.mutate({ id: x.id, status: "paid" }),
												})
											}
										>
											Tandai lunas
										</Button>
									</div>
								) : null}
							</div>
						))
					)}
				</CardContent>
			</Card>
			<Card>
				<CardHeader>
					<CardTitle>Tagihan perpanjangan</CardTitle>
					<CardDescription>
						Jumlah mengikuti harga paket layanan.
					</CardDescription>
				</CardHeader>
				<CardContent>
					<form
						className="flex flex-col gap-3"
						onSubmit={(e) => {
							e.preventDefault();
							const form = new FormData(e.currentTarget);
							invoiceCreate.mutate({
								serviceId: String(form.get("serviceId") ?? ""),
								months: Number(form.get("months")) || 1,
							});
						}}
					>
						<Field label="Layanan" required>
							<select name="serviceId" required className={selectCls}>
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
								defaultValue={1}
							/>
						</Field>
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

export function SupportSection({ d }: { d: KukerHubDash }) {
	const opts = useKukerHubOpts();
	const ticketStatus = api.kukerhub.ticketStatus.useMutation(
		opts("Status tiket diperbarui."),
	);
	const ticketReply = api.kukerhub.ticketUpdate.useMutation(
		opts("Balasan terkirim."),
	);
	const [replying, setReplying] = useState<string | null>(null);
	return (
		<Card>
			<CardHeader>
				<CardTitle>Tiket ({d.tickets.length})</CardTitle>
				<CardDescription>Tiket dibuat pelanggan.</CardDescription>
			</CardHeader>
			<CardContent>
				{d.tickets.length === 0 ? (
					<Empty text="Belum ada tiket." />
				) : (
					d.tickets.map((t) => (
						<div key={t.id} className="border-b py-3 last:border-0">
							<div className="flex flex-wrap items-center justify-between gap-2">
								<div className="min-w-0">
									<p className="truncate text-sm font-medium">{t.subject}</p>
									<p className="truncate text-xs text-muted-foreground">
										{customerNameOf(d, t.customerId)} ·{" "}
										{fmtDateOnly(t.createdAt)}
										{t.body ? ` · ${t.body}` : ""}
									</p>
								</div>
								<StatusBadge status={t.status} />
							</div>
							<div className="mt-2 flex flex-wrap gap-2">
								<Button
									size="sm"
									variant="outline"
									onClick={() => setReplying(replying === t.id ? null : t.id)}
								>
									Balas
								</Button>
								{(["open", "answered", "closed"] as const).map((st) => (
									<Button
										key={st}
										size="sm"
										variant={t.status === st ? "default" : "outline"}
										disabled={ticketStatus.isPending}
										onClick={() =>
											ticketStatus.mutate({ id: t.id, status: st })
										}
									>
										{st === "open"
											? "Terbuka"
											: st === "answered"
												? "Dijawab"
												: "Selesai"}
									</Button>
								))}
							</div>
							{replying === t.id ? (
								<form
									className="mt-3 flex flex-col gap-2"
									onSubmit={(e) => {
										e.preventDefault();
										const body = String(
											new FormData(e.currentTarget).get("body") ?? "",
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
					))
				)}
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
			setMsg("Tersimpan.");
			toast.success("Tersimpan.");
		},
		onError: (e) => {
			setMsg(e.message);
			toast.error(e.message);
		},
	});
	const remove = api.kukerhub.paymentConfigDelete.useMutation({
		onSuccess: () => {
			utils.kukerhub.summary.invalidate();
			setMsg("Dihapus.");
			toast.success("Dihapus.");
		},
		onError: (e) => {
			setMsg(e.message);
			toast.error(e.message);
		},
	});
	const rows: Array<[string, boolean, string]> = [
		["Paymenter", s.paymenterConfigured, ""],
		[
			"QRIS",
			s.sumopodQrisConfigured,
			`${s.payment.environment} · secret ${s.payment.webhookSecretConfigured ? "terisi" : "belum diisi"} · token ${s.payment.webhookTokenConfigured ? "terisi" : "belum diisi"}${s.payment.configured ? "" : " · isi kunci di form ini"}`,
		],
		[
			"Provisioning container",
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
						<Field label="API key">
							<Input
								name="apiKey"
								type="password"
								autoComplete="off"
								aria-label="API key QRIS"
								placeholder={
									s.payment.configured
										? "Sudah terisi, isi untuk mengganti"
										: "Tempel API key sandbox"
								}
							/>
						</Field>
						<Field label="Webhook signing secret">
							<Input
								name="webhookSigningSecret"
								type="password"
								autoComplete="off"
								aria-label="Webhook signing secret"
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
										onConfirm: () => remove.mutate(),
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
					<CardTitle>Status sambungan</CardTitle>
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
									variant={ready ? "default" : "outline"}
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
						<Empty text="Belum ada serangan tercatat." />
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
										IP {log.ip ?? "-"} · {fmtDateOnly(log.createdAt)}
										{log.detail ? ` · ${log.detail}` : ""}
									</p>
								</div>
								<Badge variant="outline" className="shrink-0">
									{log.kind === "honeypot" ? "Honeypot" : "Ditolak"}
								</Badge>
							</div>
						))
					)}
				</CardContent>
			</Card>
		</div>
	);
}
