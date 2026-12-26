import type { inferRouterOutputs } from "@trpc/server";
import { Server } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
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
import { Progress } from "~/components/ui/progress";
import { Separator } from "~/components/ui/separator";
import {
	type KukerHubSection,
	kukerHubSectionLabel,
} from "~/lib/kuker-sections";
import { api } from "~/utils/api";
import { KukerHubActivityChart } from "../kukerkey/kuker-charts";

type Dash = inferRouterOutputs<AppRouter>["kukerhub"]["dashboard"];
const fmtIdr = (v: number) =>
	`Rp${new Intl.NumberFormat("id-ID").format(Math.round(v))}`;
const fmtDate = (v: string | null) => {
	if (!v) return "-";
	const d = new Date(v);
	return Number.isNaN(d.getTime())
		? v
		: new Intl.DateTimeFormat("id-ID", {
				day: "numeric",
				month: "short",
				year: "numeric",
			}).format(d);
};
const today = () => new Date().toISOString().slice(0, 10);
const plusMonth = () => {
	const d = new Date();
	d.setMonth(d.getMonth() + 1);
	return d.toISOString().slice(0, 10);
};
const selectCls =
	"flex h-9 w-full min-w-0 rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs outline-none focus-visible:border-ring";

function Field({
	label,
	required,
	children,
}: {
	label: string;
	required?: boolean;
	children: React.ReactNode;
}) {
	return (
		<div className="flex min-w-0 flex-col gap-1.5">
			<Label className="text-xs">
				{label}
				{required ? <span className="text-destructive"> *</span> : null}
			</Label>
			{children}
		</div>
	);
}
function FormReason({ children }: { children: React.ReactNode }) {
	return <p className="text-xs text-muted-foreground">{children}</p>;
}
const emailValid = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
function Empty({ text }: { text: string }) {
	return (
		<p className="py-6 text-center text-sm text-muted-foreground">{text}</p>
	);
}
function StatusBadge({ status }: { status: string }) {
	const label: Record<string, string> = {
		active: "Aktif",
		inactive: "Nonaktif",
		suspended: "Ditangguhkan",
		stopped: "Berhenti",
		paid: "Lunas",
		unpaid: "Belum dibayar",
		pending: "Menunggu pembayaran",
		completed: "Pembayaran selesai",
		failed: "Pembayaran gagal",
		expired: "Kedaluwarsa",
		open: "Terbuka",
		answered: "Dijawab",
		closed: "Selesai",
		yes: "Aktif",
		no: "Nonaktif",
	};
	return (
		<Badge
			variant={
				["active", "paid", "yes"].includes(status) ? "default" : "outline"
			}
			className="shrink-0 whitespace-nowrap"
		>
			{label[status] ?? status}
		</Badge>
	);
}

export function ShowKukerHub({
	section = "ringkasan",
}: {
	section?: KukerHubSection;
}) {
	const utils = api.useUtils();
	const summary = api.kukerhub.summary.useQuery();
	const dash = api.kukerhub.dashboard.useQuery();
	const invalidate = () => utils.kukerhub.dashboard.invalidate();
	const opts = (success: string) => ({
		onSuccess: () => {
			invalidate();
			toast.success(success);
		},
		onError: (e: { message: string }) => toast.error(e.message),
	});
	const customerCreate = api.kukerhub.customerCreate.useMutation(
		opts("Pelanggan tersimpan."),
	);
	const customerUpdate = api.kukerhub.customerUpdate.useMutation(
		opts("Pelanggan diperbarui."),
	);
	const planCreate = api.kukerhub.planCreate.useMutation(
		opts("Paket tersimpan."),
	);
	const planUpdate = api.kukerhub.planUpdate.useMutation(
		opts("Paket diperbarui."),
	);
	const serviceCreate = api.kukerhub.serviceCreate.useMutation(
		opts("Layanan dibuat."),
	);
	const serviceStatus = api.kukerhub.serviceStatus.useMutation(
		opts("Status layanan diperbarui."),
	);
	const domainCreate = api.kukerhub.domainCreate.useMutation(
		opts("Domain tersimpan."),
	);
	const domainStatus = api.kukerhub.domainStatus.useMutation(
		opts("Status domain diperbarui."),
	);
	const invoiceCreate = api.kukerhub.invoiceCreate.useMutation(
		opts("Tagihan dibuat."),
	);
	const invoiceStatus = api.kukerhub.invoiceStatus.useMutation(
		opts("Status tagihan diperbarui."),
	);
	const [qrisMessages, setQrisMessages] = useState<Record<string, string>>({});
	const invoiceCreateQris = api.kukerhub.invoiceCreateQris.useMutation({
		onSuccess: (result, variables) => {
			invalidate();
			setQrisMessages((m) => ({
				...m,
				[variables.id]:
					result.error ??
					result.message ??
					`QRIS ${result.environment} dibuat, status ${result.paymentStatus ?? "pending"}.`,
			}));
		},
		onError: (error, variables) =>
			setQrisMessages((m) => ({ ...m, [variables.id]: error.message })),
	});
	const meteringCreate = api.kukerhub.meteringCreate.useMutation(
		opts("Catatan pemakaian tersimpan."),
	);
	const [payMsg, setPayMsg] = useState("");
	const paymentConfigSave = api.kukerhub.paymentConfigSave.useMutation({
		onSuccess: () => {
			utils.kukerhub.summary.invalidate();
			setForm((f) => ({ ...f, payApiKey: "", payWebhookSecret: "" }));
			setPayMsg("Konfigurasi QRIS tersimpan terenkripsi.");
			toast.success("Konfigurasi QRIS tersimpan terenkripsi.");
		},
		onError: (e) => {
			setPayMsg(e.message);
			toast.error(e.message);
		},
	});
	const paymentConfigDelete = api.kukerhub.paymentConfigDelete.useMutation({
		onSuccess: () => {
			utils.kukerhub.summary.invalidate();
			setPayMsg("Konfigurasi QRIS dihapus.");
			toast.success("Konfigurasi QRIS dihapus.");
		},
		onError: (e) => {
			setPayMsg(e.message);
			toast.error(e.message);
		},
	});
	const ticketCreate = api.kukerhub.ticketCreate.useMutation(
		opts("Tiket dibuat."),
	);
	const ticketStatus = api.kukerhub.ticketStatus.useMutation(
		opts("Status tiket diperbarui."),
	);

	const [form, setForm] = useState<Record<string, string>>({});
	const [editingCustomer, setEditingCustomer] = useState<string | null>(null);
	const [editingPlan, setEditingPlan] = useState<string | null>(null);
	useEffect(() => {
		document.title = `KukerHub · ${kukerHubSectionLabel(section)} · KukerNet`;
	}, [section]);
	const [confirm, setConfirm] = useState<{
		title: string;
		description: string;
		actionLabel: string;
		onConfirm: () => void;
	} | null>(null);
	const get = (k: string, fallback = "") => form[k] ?? fallback;
	const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));
	const num = (k: string) => Number.parseInt(get(k, "0"), 10) || 0;

	if (dash.isLoading || summary.isLoading)
		return <p className="text-sm text-muted-foreground">Memuat KukerHub...</p>;
	if (dash.error || !dash.data || !summary.data)
		return (
			<p className="text-sm text-destructive">
				KukerHub belum bisa dimuat. {dash.error?.message ?? ""}
			</p>
		);
	const d: Dash = dash.data;
	const s = summary.data;
	const customerName = (id: string | null) =>
		d.customers.find((c) => c.id === id)?.name ?? "-";
	const planName = (id: string) =>
		d.plans.find((p) => p.id === id)?.name ?? "-";
	const serviceLabel = (id: string | null) =>
		d.services.find((x) => x.id === id)?.label ?? "-";

	const header = (
		<header>
			<div className="flex flex-wrap items-center gap-2">
				<Server className="size-6" />
				<h1 className="text-[22px] leading-tight font-semibold sm:text-2xl">
					KukerHub · {kukerHubSectionLabel(section)}
				</h1>
				<Badge variant="secondary">Lokal</Badge>
			</div>
			{section === "ringkasan" && (
				<p className="mt-1 max-w-xl text-sm leading-5 text-muted-foreground">
					Data pelanggan, paket, layanan, domain, tagihan, dan pemakaian
					dikelola di database KukerNet. Provisioning VPS dan registrar domain
					asli belum tersambung provider.
				</p>
			)}
		</header>
	);

	let body: React.ReactNode = null;

	if (section === "ringkasan") {
		const cards: Array<[string, string, boolean]> = [
			["Pelanggan aktif", String(d.stats.customers), false],
			["Layanan aktif", String(d.stats.activeServices), false],
			[
				"Tagihan belum dibayar",
				`${d.stats.unpaidInvoices} · ${fmtIdr(d.stats.unpaidAmount)}`,
				d.stats.unpaidInvoices > 0,
			],
			["Pendapatan bulan ini", fmtIdr(d.stats.revenueThisMonth), false],
		];
		body = (
			<div className="flex flex-col gap-4">
				<div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
					{cards.map(([label, value, accent]) => (
						<Card
							key={label}
							className={
								accent ? "border-destructive/50 bg-destructive/5" : undefined
							}
						>
							<CardContent className="p-4">
								<p className="text-xs text-muted-foreground">{label}</p>
								<p className="mt-1 text-lg leading-snug font-semibold break-words">
									{value}
								</p>
							</CardContent>
						</Card>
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
						<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
							<CardTitle>Layanan terbaru</CardTitle>
						</CardHeader>
						<CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
							{d.services.length === 0 ? (
								<Empty text="Belum ada layanan. Buat pelanggan dan paket dulu, lalu layanan." />
							) : (
								d.services.slice(0, 5).map((x) => (
									<div
										key={x.id}
										className="flex items-center justify-between gap-3 border-b py-2.5 last:border-0"
									>
										<div className="min-w-0">
											<p className="truncate text-sm font-medium">{x.label}</p>
											<p className="truncate text-xs text-muted-foreground">
												{customerName(x.customerId)} · {planName(x.planId)} ·
												jatuh tempo {fmtDate(x.dueDate)}
											</p>
										</div>
										<StatusBadge status={x.status} />
									</div>
								))
							)}
						</CardContent>
					</Card>
					<Card>
						<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
							<CardTitle>Perlu perhatian</CardTitle>
						</CardHeader>
						<CardContent className="flex flex-col gap-2 p-4 pt-0 text-sm sm:p-6 sm:pt-0">
							<p>{d.stats.unpaidInvoices} tagihan belum dibayar.</p>
							<p>{d.stats.openTickets} tiket support belum selesai.</p>
							<p className="text-muted-foreground">
								{s.payment.configured
									? `QRIS Sumopod ${s.payment.environment} tersambung, tagihan bisa dibayar lewat QRIS. Provisioning otomatis belum tersambung, layanan masih dicatat manual.`
									: "QRIS Sumopod belum dikonfigurasi, isi kuncinya di section QRIS Sumopod. Sementara itu pembayaran dan layanan dicatat manual di sini."}
							</p>
						</CardContent>
					</Card>
				</div>
			</div>
		);
	} else if (section === "pelanggan") {
		body = (
			<div className="grid gap-4 lg:grid-cols-[1fr_320px]">
				<Card>
					<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
						<CardTitle>Pelanggan ({d.customers.length})</CardTitle>
					</CardHeader>
					<CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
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
											{fmtDate(c.createdAt)}
										</p>
									</div>
									<div className="flex flex-wrap items-center gap-2">
										<StatusBadge status={c.status} />
										<Button
											size="sm"
											variant="outline"
											onClick={() => {
												setEditingCustomer(c.id);
												setForm((f) => ({
													...f,
													cName: c.name,
													cEmail: c.email,
													cPhone: c.phone ?? "",
												}));
											}}
										>
											Edit
										</Button>
										<Button
											size="sm"
											variant="outline"
											onClick={() => {
												const toggle = () =>
													customerUpdate.mutate({
														id: c.id,
														name: c.name,
														email: c.email,
														phone: c.phone ?? undefined,
														notes: c.notes ?? undefined,
														status:
															c.status === "active" ? "inactive" : "active",
													});
												if (c.status === "active") {
													setConfirm({
														title: `Nonaktifkan ${c.name}?`,
														description:
															"Pelanggan ditandai nonaktif. Datanya tidak dihapus dan bisa diaktifkan lagi.",
														actionLabel: "Nonaktifkan",
														onConfirm: toggle,
													});
												} else toggle();
											}}
										>
											{c.status === "active" ? "Nonaktifkan" : "Aktifkan"}
										</Button>
									</div>
								</div>
							))
						)}
					</CardContent>
				</Card>
				<Card>
					<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
						<CardTitle>
							{editingCustomer ? "Edit pelanggan" : "Tambah pelanggan"}
						</CardTitle>
					</CardHeader>
					<CardContent className="flex flex-col gap-3 p-4 pt-0 sm:p-6 sm:pt-0">
						<Field label="Nama" required>
							<Input
								value={get("cName")}
								onChange={(e) => set("cName", e.target.value)}
							/>
						</Field>
						<Field label="Email" required>
							<Input
								value={get("cEmail")}
								onChange={(e) => set("cEmail", e.target.value)}
							/>
						</Field>
						<Field label="Telepon (opsional)">
							<Input
								value={get("cPhone")}
								onChange={(e) => set("cPhone", e.target.value)}
							/>
						</Field>
						<Button
							disabled={
								!get("cName").trim() ||
								!emailValid(get("cEmail")) ||
								customerCreate.isPending ||
								customerUpdate.isPending
							}
							onClick={() => {
								const done = () => {
									setEditingCustomer(null);
									setForm((f) => ({ ...f, cName: "", cEmail: "", cPhone: "" }));
								};
								if (editingCustomer) {
									const current = d.customers.find(
										(c) => c.id === editingCustomer,
									);
									customerUpdate.mutate(
										{
											id: editingCustomer,
											name: get("cName").trim(),
											email: get("cEmail").trim(),
											phone: get("cPhone") || undefined,
											notes: current?.notes ?? undefined,
											status:
												current?.status === "inactive" ? "inactive" : "active",
										},
										{ onSuccess: done },
									);
								} else {
									customerCreate.mutate(
										{
											name: get("cName").trim(),
											email: get("cEmail").trim(),
											phone: get("cPhone") || undefined,
										},
										{ onSuccess: done },
									);
								}
							}}
						>
							{editingCustomer ? "Simpan perubahan" : "Simpan pelanggan"}
						</Button>
						{editingCustomer && (
							<Button
								variant="outline"
								onClick={() => {
									setEditingCustomer(null);
									setForm((f) => ({ ...f, cName: "", cEmail: "", cPhone: "" }));
								}}
							>
								Batal edit
							</Button>
						)}
						{!get("cName").trim() || !emailValid(get("cEmail")) ? (
							<FormReason>Isi nama dan email yang valid dulu.</FormReason>
						) : null}
					</CardContent>
				</Card>
			</div>
		);
	} else if (section === "paket") {
		body = (
			<div className="grid gap-4 lg:grid-cols-[1fr_320px]">
				<div className="grid gap-3 sm:grid-cols-2">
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
										Bandwidth {p.bandwidthGb} GB · Storage {p.storageGb} GB ·
										CPU {p.cpuCores} core
									</p>
									<div className="flex flex-wrap gap-2">
										<Button
											size="sm"
											variant="outline"
											onClick={() => {
												setEditingPlan(p.id);
												setForm((f) => ({
													...f,
													pName: p.name,
													pPrice: String(p.priceRupiah),
													pSpecs: p.specs ?? "",
													pBw: String(p.bandwidthGb),
													pDisk: String(p.storageGb),
													pCpu: String(p.cpuCores),
												}));
											}}
										>
											Edit
										</Button>
										<Button
											size="sm"
											variant="outline"
											onClick={() => {
												const toggle = () =>
													planUpdate.mutate({
														id: p.id,
														name: p.name,
														priceRupiah: p.priceRupiah,
														specs: p.specs ?? undefined,
														bandwidthGb: p.bandwidthGb,
														storageGb: p.storageGb,
														cpuCores: p.cpuCores,
														active: p.active === "yes" ? "no" : "yes",
													});
												if (p.active === "yes") {
													setConfirm({
														title: `Nonaktifkan paket ${p.name}?`,
														description:
															"Paket ditandai nonaktif. Layanan yang sudah memakai paket ini tidak berubah.",
														actionLabel: "Nonaktifkan",
														onConfirm: toggle,
													});
												} else toggle();
											}}
										>
											{p.active === "yes" ? "Nonaktifkan" : "Aktifkan"}
										</Button>
									</div>
								</CardContent>
							</Card>
						))
					)}
				</div>
				<Card>
					<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
						<CardTitle>{editingPlan ? "Edit paket" : "Tambah paket"}</CardTitle>
					</CardHeader>
					<CardContent className="flex flex-col gap-3 p-4 pt-0 sm:p-6 sm:pt-0">
						<Field label="Nama paket" required>
							<Input
								value={get("pName")}
								onChange={(e) => set("pName", e.target.value)}
							/>
						</Field>
						<Field label="Harga per bulan (Rp)" required>
							<Input
								type="number"
								value={get("pPrice")}
								onChange={(e) => set("pPrice", e.target.value)}
							/>
						</Field>
						<Field label="Spesifikasi">
							<Input
								value={get("pSpecs")}
								onChange={(e) => set("pSpecs", e.target.value)}
								placeholder="2 vCPU, 4 GB RAM"
							/>
						</Field>
						<div className="grid grid-cols-3 gap-2">
							<Field label="Bandwidth GB">
								<Input
									type="number"
									value={get("pBw")}
									onChange={(e) => set("pBw", e.target.value)}
								/>
							</Field>
							<Field label="Disk GB">
								<Input
									type="number"
									value={get("pDisk")}
									onChange={(e) => set("pDisk", e.target.value)}
								/>
							</Field>
							<Field label="CPU">
								<Input
									type="number"
									value={get("pCpu")}
									onChange={(e) => set("pCpu", e.target.value)}
								/>
							</Field>
						</div>
						<Button
							disabled={
								!get("pName").trim() ||
								num("pPrice") <= 0 ||
								planCreate.isPending ||
								planUpdate.isPending
							}
							onClick={() => {
								const done = () => {
									setEditingPlan(null);
									setForm((f) => ({
										...f,
										pName: "",
										pPrice: "",
										pSpecs: "",
										pBw: "",
										pDisk: "",
										pCpu: "",
									}));
								};
								const values = {
									name: get("pName").trim(),
									priceRupiah: num("pPrice"),
									specs: get("pSpecs") || undefined,
									bandwidthGb: num("pBw"),
									storageGb: num("pDisk"),
									cpuCores: num("pCpu"),
								};
								if (editingPlan) {
									const current = d.plans.find((p) => p.id === editingPlan);
									planUpdate.mutate(
										{
											id: editingPlan,
											...values,
											active: current?.active === "no" ? "no" : "yes",
										},
										{ onSuccess: done },
									);
								} else {
									planCreate.mutate(values, { onSuccess: done });
								}
							}}
						>
							{editingPlan ? "Simpan perubahan" : "Simpan paket"}
						</Button>
						{editingPlan && (
							<Button
								variant="outline"
								onClick={() => {
									setEditingPlan(null);
									setForm((f) => ({
										...f,
										pName: "",
										pPrice: "",
										pSpecs: "",
										pBw: "",
										pDisk: "",
										pCpu: "",
									}));
								}}
							>
								Batal edit
							</Button>
						)}
						{!get("pName").trim() || num("pPrice") <= 0 ? (
							<FormReason>
								Isi nama paket dan harga di atas Rp0 dulu.
							</FormReason>
						) : null}
					</CardContent>
				</Card>
			</div>
		);
	} else if (section === "layanan") {
		body = (
			<div className="grid gap-4 lg:grid-cols-[1fr_320px]">
				<Card>
					<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
						<CardTitle>Layanan ({d.services.length})</CardTitle>
						<CardDescription>
							Status dicatat di sini, provisioning VPS asli belum tersambung.
						</CardDescription>
					</CardHeader>
					<CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
						{d.services.length === 0 ? (
							<Empty text="Belum ada layanan." />
						) : (
							d.services.map((x) => (
								<div key={x.id} className="border-b py-3 last:border-0">
									<div className="flex flex-wrap items-center justify-between gap-2">
										<div className="min-w-0">
											<p className="truncate text-sm font-medium">{x.label}</p>
											<p className="truncate text-xs text-muted-foreground">
												{customerName(x.customerId)} · {planName(x.planId)} ·{" "}
												{fmtDate(x.startDate)} sampai {fmtDate(x.dueDate)}
											</p>
										</div>
										<StatusBadge status={x.status} />
									</div>
									<div className="mt-2 flex flex-wrap gap-2">
										{(["active", "suspended", "stopped"] as const).map((st) => (
											<Button
												key={st}
												size="sm"
												variant={x.status === st ? "default" : "outline"}
												onClick={() => {
													if (st === "stopped" && x.status !== "stopped") {
														setConfirm({
															title: `Hentikan layanan ${x.label}?`,
															description:
																"Status layanan dicatat berhenti. Data layanan tidak dihapus.",
															actionLabel: "Berhenti",
															onConfirm: () =>
																serviceStatus.mutate({
																	id: x.id,
																	status: st,
																}),
														});
													} else {
														serviceStatus.mutate({ id: x.id, status: st });
													}
												}}
											>
												{st === "active"
													? "Aktif"
													: st === "suspended"
														? "Ditangguhkan"
														: "Berhenti"}
											</Button>
										))}
									</div>
								</div>
							))
						)}
					</CardContent>
				</Card>
				<Card>
					<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
						<CardTitle>Buat layanan</CardTitle>
					</CardHeader>
					<CardContent className="flex flex-col gap-3 p-4 pt-0 sm:p-6 sm:pt-0">
						<Field label="Pelanggan">
							<select
								className={selectCls}
								value={get("sCustomer", d.customers[0]?.id ?? "")}
								onChange={(e) => set("sCustomer", e.target.value)}
							>
								{d.customers.map((c) => (
									<option key={c.id} value={c.id}>
										{c.name}
									</option>
								))}
							</select>
						</Field>
						<Field label="Paket">
							<select
								className={selectCls}
								value={get("sPlan", d.plans[0]?.id ?? "")}
								onChange={(e) => set("sPlan", e.target.value)}
							>
								{d.plans.map((p) => (
									<option key={p.id} value={p.id}>
										{p.name} · {fmtIdr(p.priceRupiah)}
									</option>
								))}
							</select>
						</Field>
						<Field label="Label layanan">
							<Input
								value={get("sLabel")}
								onChange={(e) => set("sLabel", e.target.value)}
								placeholder="vps-toko-01"
							/>
						</Field>
						<div className="grid grid-cols-2 gap-2">
							<Field label="Mulai">
								<Input
									type="date"
									value={get("sStart", today())}
									onChange={(e) => set("sStart", e.target.value)}
								/>
							</Field>
							<Field label="Jatuh tempo">
								<Input
									type="date"
									value={get("sDue", plusMonth())}
									onChange={(e) => set("sDue", e.target.value)}
								/>
							</Field>
						</div>
						<Button
							disabled={
								!get("sLabel") ||
								d.customers.length === 0 ||
								d.plans.length === 0 ||
								serviceCreate.isPending
							}
							onClick={() =>
								serviceCreate.mutate(
									{
										customerId: get("sCustomer", d.customers[0]?.id ?? ""),
										planId: get("sPlan", d.plans[0]?.id ?? ""),
										label: get("sLabel"),
										startDate: get("sStart", today()),
										dueDate: get("sDue", plusMonth()),
									},
									{ onSuccess: () => set("sLabel", "") },
								)
							}
						>
							Buat layanan
						</Button>
					</CardContent>
				</Card>
			</div>
		);
	} else if (section === "domain") {
		body = (
			<div className="grid gap-4 lg:grid-cols-[1fr_320px]">
				<Card>
					<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
						<CardTitle>Domain ({d.domains.length})</CardTitle>
						<CardDescription>
							Dicatat manual, belum tersambung registrar.
						</CardDescription>
					</CardHeader>
					<CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
						{d.domains.length === 0 ? (
							<Empty text="Belum ada domain." />
						) : (
							d.domains.map((x) => (
								<div
									key={x.id}
									className="flex flex-wrap items-center justify-between gap-2 border-b py-3 last:border-0"
								>
									<div className="min-w-0">
										<p className="truncate text-sm font-medium">{x.domain}</p>
										<p className="truncate text-xs text-muted-foreground">
											{serviceLabel(x.serviceId)} · kedaluwarsa{" "}
											{fmtDate(x.expiresAt)}
										</p>
									</div>
									<div className="flex items-center gap-2">
										<StatusBadge status={x.status} />
										<Button
											size="sm"
											variant="outline"
											onClick={() =>
												domainStatus.mutate({
													id: x.id,
													status: x.status === "active" ? "expired" : "active",
												})
											}
										>
											{x.status === "active"
												? "Tandai kedaluwarsa"
												: "Aktifkan"}
										</Button>
									</div>
								</div>
							))
						)}
					</CardContent>
				</Card>
				<Card>
					<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
						<CardTitle>Tambah domain</CardTitle>
					</CardHeader>
					<CardContent className="flex flex-col gap-3 p-4 pt-0 sm:p-6 sm:pt-0">
						<Field label="Domain">
							<Input
								value={get("dName")}
								onChange={(e) => set("dName", e.target.value)}
								placeholder="toko.example.com"
							/>
						</Field>
						<Field label="Layanan">
							<select
								className={selectCls}
								value={get("dService")}
								onChange={(e) => set("dService", e.target.value)}
							>
								<option value="">Tanpa layanan</option>
								{d.services.map((x) => (
									<option key={x.id} value={x.id}>
										{x.label}
									</option>
								))}
							</select>
						</Field>
						<Field label="Kedaluwarsa">
							<Input
								type="date"
								value={get("dExp")}
								onChange={(e) => set("dExp", e.target.value)}
							/>
						</Field>
						<Button
							disabled={!get("dName") || domainCreate.isPending}
							onClick={() =>
								domainCreate.mutate(
									{
										domain: get("dName"),
										serviceId: get("dService") || undefined,
										expiresAt: get("dExp") || undefined,
									},
									{ onSuccess: () => set("dName", "") },
								)
							}
						>
							Simpan domain
						</Button>
					</CardContent>
				</Card>
			</div>
		);
	} else if (section === "tagihan") {
		body = (
			<div className="grid gap-4 lg:grid-cols-[1fr_320px]">
				<Card>
					<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
						<CardTitle>Tagihan ({d.invoices.length})</CardTitle>
						<CardDescription>
							{s.payment.configured
								? `QRIS Sumopod ${s.payment.environment} tersambung. Tagihan lunas otomatis lewat webhook.`
								: "QRIS Sumopod belum dikonfigurasi. Isi kuncinya di section QRIS Sumopod, sementara itu pembayaran dicatat manual."}
						</CardDescription>
					</CardHeader>
					<CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
						{d.invoices.length === 0 ? (
							<Empty text="Belum ada tagihan." />
						) : (
							d.invoices.map((x) => (
								<div key={x.id} className="border-b py-3 last:border-0">
									<div className="flex flex-wrap items-center justify-between gap-2">
										<div className="min-w-0">
											<p className="text-sm font-medium">
												{fmtIdr(x.amountRupiah)} · {serviceLabel(x.serviceId)}
											</p>
											<p className="truncate text-xs text-muted-foreground">
												jatuh tempo {fmtDate(x.dueDate)}
												{x.paidAt ? ` · lunas ${fmtDate(x.paidAt)}` : ""}
											</p>
										</div>
										<div className="flex flex-wrap items-center gap-2">
											<StatusBadge status={x.status} />
											{x.status !== "paid" ? (
												<span className="flex flex-col gap-1">
													<Button
														size="sm"
														disabled={
															invoiceCreateQris.isPending ||
															!s.payment.configured
														}
														onClick={() =>
															invoiceCreateQris.mutate({ id: x.id })
														}
													>
														Buat QRIS {s.payment.environment}
													</Button>
													{!s.payment.configured && (
														<span className="text-xs text-muted-foreground">
															Isi kunci QRIS dulu di section QRIS Sumopod.
														</span>
													)}
												</span>
											) : null}
											<Button
												size="sm"
												variant="outline"
												onClick={() =>
													invoiceStatus.mutate({
														id: x.id,
														status: x.status === "paid" ? "unpaid" : "paid",
													})
												}
											>
												{x.status === "paid"
													? "Batalkan lunas"
													: "Tandai lunas"}
											</Button>
										</div>
									</div>
									{x.paymentStatus || qrisMessages[x.id] ? (
										<div className="mt-2 flex min-w-0 flex-col gap-1.5 text-xs text-muted-foreground">
											{qrisMessages[x.id] ? <p>{qrisMessages[x.id]}</p> : null}
											{x.paymentStatus ? (
												<p className="flex flex-wrap items-center gap-2">
													<StatusBadge status={x.paymentStatus} />
													<span>
														QRIS {x.paymentEnvironment ?? s.payment.environment}
														{x.paymentExpiresAt
															? ` · kedaluwarsa ${fmtDate(x.paymentExpiresAt)}`
															: ""}
													</span>
												</p>
											) : null}
											{x.paymentLinkUrl ? (
												<a
													href={x.paymentLinkUrl}
													target="_blank"
													rel="noreferrer"
													className="break-all text-primary underline underline-offset-2"
												>
													{x.paymentLinkUrl}
												</a>
											) : null}
											{x.paymentQrPayload ? (
												<div className="flex min-w-0 items-start gap-2">
													<code className="min-w-0 flex-1 rounded-md bg-muted px-2 py-1.5 font-mono text-[11px] break-all">
														{x.paymentQrPayload}
													</code>
													<Button
														size="sm"
														variant="outline"
														onClick={() =>
															navigator.clipboard?.writeText(
																x.paymentQrPayload ?? "",
															)
														}
													>
														Salin QR
													</Button>
												</div>
											) : null}
										</div>
									) : null}
								</div>
							))
						)}
					</CardContent>
				</Card>
				<Card>
					<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
						<CardTitle>Buat tagihan</CardTitle>
					</CardHeader>
					<CardContent className="flex flex-col gap-3 p-4 pt-0 sm:p-6 sm:pt-0">
						<Field label="Layanan">
							<select
								className={selectCls}
								value={get("iService", d.services[0]?.id ?? "")}
								onChange={(e) => set("iService", e.target.value)}
							>
								{d.services.map((x) => (
									<option key={x.id} value={x.id}>
										{x.label} · {customerName(x.customerId)}
									</option>
								))}
							</select>
						</Field>
						<Field label="Jumlah (Rp)" required>
							<Input
								type="number"
								value={get("iAmount")}
								onChange={(e) => set("iAmount", e.target.value)}
							/>
						</Field>
						<Field label="Jatuh tempo">
							<Input
								type="date"
								value={get("iDue", plusMonth())}
								onChange={(e) => set("iDue", e.target.value)}
							/>
						</Field>
						<Button
							disabled={
								d.services.length === 0 ||
								num("iAmount") <= 0 ||
								invoiceCreate.isPending
							}
							onClick={() =>
								invoiceCreate.mutate({
									serviceId: get("iService", d.services[0]?.id ?? ""),
									amountRupiah: num("iAmount"),
									dueDate: get("iDue", plusMonth()),
								})
							}
						>
							Buat tagihan
						</Button>
						{d.services.length === 0 ? (
							<FormReason>
								Buat{" "}
								<a
									className="text-primary underline underline-offset-2"
									href="/dashboard/kukerhub?section=layanan"
								>
									layanan
								</a>{" "}
								dulu.
							</FormReason>
						) : num("iAmount") <= 0 ? (
							<FormReason>Isi jumlah tagihan di atas Rp0 dulu.</FormReason>
						) : null}
					</CardContent>
				</Card>
			</div>
		);
	} else if (section === "kuota-metering") {
		body = (
			<div className="grid gap-4 lg:grid-cols-[1fr_320px]">
				<div className="flex flex-col gap-3">
					{d.services.length === 0 ? (
						<Card>
							<CardContent className="p-4">
								<Empty text="Belum ada layanan untuk dicatat pemakaiannya." />
							</CardContent>
						</Card>
					) : (
						d.services.map((x) => {
							const plan = d.plans.find((p) => p.id === x.planId);
							const latest = d.metering.find((m) => m.serviceId === x.id);
							const rows: Array<[string, number, number, string]> = [
								[
									"Bandwidth",
									latest?.bandwidthGb ?? 0,
									plan?.bandwidthGb ?? 0,
									"GB",
								],
								["Storage", latest?.storageGb ?? 0, plan?.storageGb ?? 0, "GB"],
								["CPU", latest?.cpuPercent ?? 0, 100, "%"],
							];
							return (
								<Card key={x.id}>
									<CardContent className="flex flex-col gap-3 p-4">
										<div className="flex items-center justify-between gap-2">
											<p className="min-w-0 truncate text-sm font-semibold">
												{x.label}
											</p>
											<span className="shrink-0 text-xs text-muted-foreground">
												{latest
													? `periode ${latest.period}`
													: "belum ada catatan"}
											</span>
										</div>
										{rows.map(([label, used, quota, unit]) => (
											<div key={label}>
												<div className="mb-1 flex justify-between text-xs">
													<span>{label}</span>
													<span className="text-muted-foreground">
														{used} / {quota} {unit}
													</span>
												</div>
												<Progress
													value={
														quota > 0 ? Math.min(100, (used / quota) * 100) : 0
													}
												/>
											</div>
										))}
									</CardContent>
								</Card>
							);
						})
					)}
					<p className="text-xs text-muted-foreground">
						Pencatatan pemakaian otomatis belum ada, angka dicatat manual.
					</p>
				</div>
				<Card>
					<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
						<CardTitle>Catat pemakaian</CardTitle>
					</CardHeader>
					<CardContent className="flex flex-col gap-3 p-4 pt-0 sm:p-6 sm:pt-0">
						<Field label="Layanan">
							<select
								className={selectCls}
								value={get("mService", d.services[0]?.id ?? "")}
								onChange={(e) => set("mService", e.target.value)}
							>
								{d.services.map((x) => (
									<option key={x.id} value={x.id}>
										{x.label}
									</option>
								))}
							</select>
						</Field>
						<Field label="Periode (YYYY-MM)">
							<Input
								value={get("mPeriod", today().slice(0, 7))}
								onChange={(e) => set("mPeriod", e.target.value)}
							/>
						</Field>
						<div className="grid grid-cols-3 gap-2">
							<Field label="Bandwidth GB">
								<Input
									type="number"
									value={get("mBw")}
									onChange={(e) => set("mBw", e.target.value)}
								/>
							</Field>
							<Field label="Disk GB">
								<Input
									type="number"
									value={get("mDisk")}
									onChange={(e) => set("mDisk", e.target.value)}
								/>
							</Field>
							<Field label="CPU %">
								<Input
									type="number"
									value={get("mCpu")}
									onChange={(e) => set("mCpu", e.target.value)}
								/>
							</Field>
						</div>
						<Button
							disabled={d.services.length === 0 || meteringCreate.isPending}
							onClick={() =>
								meteringCreate.mutate({
									serviceId: get("mService", d.services[0]?.id ?? ""),
									period: get("mPeriod", today().slice(0, 7)),
									bandwidthGb: num("mBw"),
									storageGb: num("mDisk"),
									cpuPercent: num("mCpu"),
								})
							}
						>
							Simpan catatan
						</Button>
						{d.services.length === 0 ? (
							<FormReason>
								Buat{" "}
								<a
									className="text-primary underline underline-offset-2"
									href="/dashboard/kukerhub?section=layanan"
								>
									layanan
								</a>{" "}
								dulu.
							</FormReason>
						) : null}
					</CardContent>
				</Card>
			</div>
		);
	} else if (section === "support") {
		body = (
			<div className="grid gap-4 lg:grid-cols-[1fr_320px]">
				<Card>
					<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
						<CardTitle>Tiket ({d.tickets.length})</CardTitle>
					</CardHeader>
					<CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
						{d.tickets.length === 0 ? (
							<Empty text="Belum ada tiket." />
						) : (
							d.tickets.map((t) => (
								<div key={t.id} className="border-b py-3 last:border-0">
									<div className="flex flex-wrap items-center justify-between gap-2">
										<p className="min-w-0 truncate text-sm font-medium">
											{t.subject}
										</p>
										<StatusBadge status={t.status} />
									</div>
									<p className="mt-0.5 truncate text-xs text-muted-foreground">
										{customerName(t.customerId)} · {fmtDate(t.createdAt)}
									</p>
									{t.body ? (
										<p className="mt-1 text-sm text-muted-foreground">
											{t.body}
										</p>
									) : null}
									<div className="mt-2 flex flex-wrap gap-2">
										{(["open", "answered", "closed"] as const).map((st) => (
											<Button
												key={st}
												size="sm"
												variant={t.status === st ? "default" : "outline"}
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
								</div>
							))
						)}
					</CardContent>
				</Card>
				<Card>
					<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
						<CardTitle>Buat tiket</CardTitle>
					</CardHeader>
					<CardContent className="flex flex-col gap-3 p-4 pt-0 sm:p-6 sm:pt-0">
						<Field label="Pelanggan">
							<select
								className={selectCls}
								value={get("tCustomer")}
								onChange={(e) => set("tCustomer", e.target.value)}
							>
								<option value="">Tanpa pelanggan</option>
								{d.customers.map((c) => (
									<option key={c.id} value={c.id}>
										{c.name}
									</option>
								))}
							</select>
						</Field>
						<Field label="Subjek" required>
							<Input
								value={get("tSubject")}
								onChange={(e) => set("tSubject", e.target.value)}
							/>
						</Field>
						<Field label="Isi">
							<Input
								value={get("tBody")}
								onChange={(e) => set("tBody", e.target.value)}
							/>
						</Field>
						<Button
							disabled={!get("tSubject") || ticketCreate.isPending}
							onClick={() =>
								ticketCreate.mutate(
									{
										subject: get("tSubject"),
										body: get("tBody") || undefined,
										customerId: get("tCustomer") || undefined,
									},
									{
										onSuccess: () =>
											setForm((f) => ({ ...f, tSubject: "", tBody: "" })),
									},
								)
							}
						>
							Buat tiket
						</Button>
						{!get("tSubject") ? (
							<FormReason>Isi subjek tiket dulu.</FormReason>
						) : null}
					</CardContent>
				</Card>
			</div>
		);
	} else {
		const rows: Array<[string, boolean, string]> = [
			[
				"Paymenter",
				s.paymenterConfigured,
				"Order dan tagihan pelanggan belum lewat Paymenter.",
			],
			[
				"QRIS Sumopod",
				s.sumopodQrisConfigured,
				`Lingkungan ${s.payment.environment} · webhook secret ${s.payment.webhookSecretConfigured ? "terisi" : "belum diisi"} · webhook token ${s.payment.webhookTokenConfigured ? "terisi" : "belum diisi"}. ${s.payment.configured ? "Buat QRIS dari section Tagihan; lunas otomatis lewat webhook /api/webhooks/sumopod." : "Isi kunci QRIS di form Konfigurasi QRIS Sumopod di halaman ini."}`,
			],
			[
				"Provider adapter",
				false,
				"Adapter lokal, AxonHub lokal, katalog sync, dan QRIS mock terbukti di foundation. Kunci provider dan Sumopod asli masih menunggu, provisioning belum tersambung.",
			],
			[
				"Provider VPS",
				s.providerConfigured,
				"Provisioning dan suspend asli belum tersambung.",
			],
			[
				"Registrar domain",
				s.registrarConfigured,
				"Domain masih dicatat manual.",
			],
		];
		const payEnv = get("payEnv", s.payment.environment);
		body = (
			<div className="grid gap-4 lg:grid-cols-[380px_1fr]">
				<Card>
					<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
						<CardTitle>Konfigurasi QRIS Sumopod</CardTitle>
						<CardDescription>
							Kunci disimpan terenkripsi di database server dan tidak pernah
							ditampilkan lagi. Kosongkan kolom untuk mempertahankan nilai lama.
						</CardDescription>
					</CardHeader>
					<CardContent className="flex flex-col gap-3 p-4 pt-0 sm:p-6 sm:pt-0">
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
								value={payEnv}
								onChange={(e) => set("payEnv", e.target.value)}
							>
								<option value="sandbox">Sandbox (uji, tanpa uang asli)</option>
								<option value="live">Live (uang asli)</option>
							</select>
						</Field>
						{payEnv === "live" ? (
							<p className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
								Peringatan: lingkungan live memakai uang asli. Pastikan kunci
								yang ditempel adalah kunci live dan webhook sudah diarahkan ke
								/api/webhooks/sumopod.
							</p>
						) : null}
						<Field label="API key Sumopod">
							<Input
								type="password"
								autoComplete="off"
								aria-label="API key Sumopod"
								placeholder={
									s.payment.configured
										? "Sudah terisi, isi untuk mengganti"
										: "Tempel API key sandbox"
								}
								value={get("payApiKey")}
								onChange={(e) => set("payApiKey", e.target.value)}
							/>
						</Field>
						<Field label="Webhook signing secret">
							<Input
								type="password"
								autoComplete="off"
								aria-label="Webhook signing secret"
								placeholder={
									s.payment.webhookSecretConfigured
										? "Sudah terisi, isi untuk mengganti"
										: "Tempel whsec_..."
								}
								value={get("payWebhookSecret")}
								onChange={(e) => set("payWebhookSecret", e.target.value)}
							/>
						</Field>
						<div className="flex flex-wrap gap-2">
							<Button
								disabled={paymentConfigSave.isPending}
								onClick={() =>
									paymentConfigSave.mutate({
										environment: payEnv === "live" ? "live" : "sandbox",
										apiKey: get("payApiKey") || undefined,
										webhookSigningSecret: get("payWebhookSecret") || undefined,
									})
								}
							>
								Simpan konfigurasi
							</Button>
							<Button
								variant="outline"
								disabled={
									paymentConfigDelete.isPending || !s.payment.configured
								}
								onClick={() =>
									setConfirm({
										title: "Hapus konfigurasi QRIS?",
										description:
											"Kunci QRIS yang tersimpan tidak bisa dilihat lagi nilainya. Setelah dihapus, tagihan tidak bisa dibayar lewat QRIS sampai kunci ditempel ulang.",
										actionLabel: "Hapus konfigurasi",
										onConfirm: () => paymentConfigDelete.mutate(),
									})
								}
							>
								Hapus konfigurasi
							</Button>
						</div>
						{payMsg ? (
							<p className="text-sm text-muted-foreground">{payMsg}</p>
						) : null}
					</CardContent>
				</Card>
				<Card>
					<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
						<CardTitle>Status sambungan</CardTitle>
						<CardDescription>
							Modul lokal berfungsi penuh untuk pencatatan. Sambungan provider
							di bawah ini yang belum ada.
						</CardDescription>
					</CardHeader>
					<CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
						{rows.map(([label, ready, note], i) => (
							<div key={label}>
								{i > 0 ? <Separator /> : null}
								<div className="flex items-center justify-between gap-3 py-3">
									<div className="min-w-0">
										<p className="text-sm font-medium">{label}</p>
										<p className="text-xs text-muted-foreground">{note}</p>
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
			</div>
		);
	}

	return (
		<div className="flex min-w-0 flex-col gap-5 sm:gap-6">
			{header}
			{body}
			<AlertDialog
				open={confirm !== null}
				onOpenChange={(open) => {
					if (!open) setConfirm(null);
				}}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>{confirm?.title}</AlertDialogTitle>
						<AlertDialogDescription>
							{confirm?.description}
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Batal</AlertDialogCancel>
						<AlertDialogAction
							onClick={() => {
								confirm?.onConfirm();
								setConfirm(null);
							}}
						>
							{confirm?.actionLabel}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</div>
	);
}
