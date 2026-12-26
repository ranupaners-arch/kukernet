import type { inferRouterOutputs } from "@trpc/server";
import { Activity, Network, Server, TriangleAlert } from "lucide-react";
import { useState } from "react";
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
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "~/components/ui/dialog";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Separator } from "~/components/ui/separator";
import { Switch } from "~/components/ui/switch";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "~/components/ui/table";
import { Textarea } from "~/components/ui/textarea";
import type {
	KukerKeyMarketingTab,
	KukerKeyPengaturanTab,
} from "~/lib/kuker-sections";
import { api } from "~/utils/api";
import { KukerKeyMonitorChart } from "./kuker-charts";
import {
	fmtDate,
	fmtIdr,
	fmtIdrPrecise,
	fmtNum,
	PartError,
	StatCard,
	StatusDot,
} from "./kukerkey-extra";

type Dashboard = inferRouterOutputs<AppRouter>["kukerkey"]["dashboard"];
type User = NonNullable<Dashboard["users"]>[number];
type Model = NonNullable<Dashboard["models"]>[number];
type Pkg = NonNullable<Dashboard["packages"]>[number];
type Provider = NonNullable<Dashboard["providers"]>[number];
type Ticket = NonNullable<Dashboard["tickets"]>["items"][number];
type Payment = NonNullable<Dashboard["payments"]>["items"][number];

export const isAdapter = (data: Dashboard) => data.source === "adapter";

export function useKukerKeyInvalidate() {
	const utils = api.useUtils();
	return () => {
		utils.kukerkey.dashboard.invalidate();
		utils.kukerkey.summary.invalidate();
	};
}

function Field({
	label,
	children,
}: {
	label: string;
	children: React.ReactNode;
}) {
	return (
		<div className="flex min-w-0 flex-col gap-1.5">
			<Label className="text-xs">{label}</Label>
			{children}
		</div>
	);
}

export function ConfirmButton({
	label,
	title,
	description,
	confirmLabel,
	disabled,
	variant,
	onConfirm,
}: {
	label: string;
	title: string;
	description: string;
	confirmLabel?: string;
	disabled?: boolean;
	variant?: "default" | "outline" | "destructive" | "secondary" | "ghost";
	onConfirm: () => void;
}) {
	return (
		<AlertDialog>
			<AlertDialogTrigger asChild>
				<Button size="sm" variant={variant ?? "outline"} disabled={disabled}>
					{label}
				</Button>
			</AlertDialogTrigger>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>{title}</AlertDialogTitle>
					<AlertDialogDescription>{description}</AlertDialogDescription>
				</AlertDialogHeader>
				<AlertDialogFooter>
					<AlertDialogCancel>Batal</AlertDialogCancel>
					<AlertDialogAction onClick={onConfirm}>
						{confirmLabel ?? label}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}

// ---------- Pengguna: saldo + status ----------

export function UserActions({
	user,
	enabled,
}: {
	user: User;
	enabled: boolean;
}) {
	const invalidate = useKukerKeyInvalidate();
	const [open, setOpen] = useState(false);
	const [amount, setAmount] = useState("");
	const [note, setNote] = useState("");
	const [msg, setMsg] = useState("");
	const credit = api.kukerkey.userCredit.useMutation({
		onSuccess: () => {
			invalidate();
			setOpen(false);
			setAmount("");
			setNote("");
		},
		onError: (e) => setMsg(e.message),
	});
	const status = api.kukerkey.userStatus.useMutation({
		onSuccess: invalidate,
		onError: (e) => setMsg(e.message),
	});
	if (!enabled) return null;
	const delta = Number(amount.replace(/[^\d-]/g, ""));
	return (
		<div className="flex flex-wrap items-center gap-1.5">
			<Dialog open={open} onOpenChange={setOpen}>
				<DialogTrigger asChild>
					<Button size="sm" variant="outline">
						Saldo
					</Button>
				</DialogTrigger>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Ubah saldo {user.name || user.email}</DialogTitle>
						<DialogDescription>
							Saldo {fmtIdr(user.balanceIdr)}. Positif menambah, negatif
							mengurangi.
						</DialogDescription>
					</DialogHeader>
					<div className="flex flex-col gap-3">
						<Field label="Jumlah (Rp, negatif untuk mengurangi)">
							<Input
								inputMode="numeric"
								placeholder="contoh 10000 atau -5000"
								value={amount}
								onChange={(e) => setAmount(e.target.value)}
							/>
						</Field>
						<Field label="Catatan">
							<Input
								placeholder="alasan penyesuaian"
								value={note}
								onChange={(e) => setNote(e.target.value)}
							/>
						</Field>
						{msg ? <p className="text-sm text-destructive">{msg}</p> : null}
					</div>
					<DialogFooter>
						<Button variant="outline" onClick={() => setOpen(false)}>
							Batal
						</Button>
						<ConfirmButton
							label="Simpan saldo"
							title="Konfirmasi perubahan saldo"
							description={`${delta >= 0 ? "Tambah" : "Kurangi"} saldo ${user.email} sebesar ${fmtIdr(Math.abs(delta))}${note ? ` dengan catatan "${note}"` : ""}. Saldo baru ${fmtIdr(user.balanceIdr + delta)}.`}
							confirmLabel="Ya, ubah saldo"
							disabled={!delta || credit.isPending}
							variant="default"
							onConfirm={() =>
								credit.mutate({ userId: user.id, deltaIdr: delta, note })
							}
						/>
					</DialogFooter>
				</DialogContent>
			</Dialog>
			<ConfirmButton
				label={user.disabled ? "Aktifkan" : "Nonaktifkan"}
				title={
					user.disabled
						? `Aktifkan ${user.email}?`
						: `Nonaktifkan ${user.email}?`
				}
				description={
					user.disabled
						? "Bisa login dan pakai API key lagi."
						: "Login dan API key ditolak, sesi dicabut. Saldo/data tetap."
				}
				disabled={status.isPending}
				variant={user.disabled ? "outline" : "destructive"}
				onConfirm={() =>
					status.mutate({ userId: user.id, disabled: !user.disabled })
				}
			/>
			{msg ? <span className="text-xs text-destructive">{msg}</span> : null}
		</div>
	);
}

// ---------- Model: aktif + markup ----------

export function ModelActions({
	model,
	enabled,
}: {
	model: Model;
	enabled: boolean;
}) {
	const invalidate = useKukerKeyInvalidate();
	const [open, setOpen] = useState(false);
	const [markup, setMarkup] = useState(
		model.markupPercent != null ? String(model.markupPercent) : "20",
	);
	const [msg, setMsg] = useState("");
	const update = api.kukerkey.modelUpdate.useMutation({
		onSuccess: () => {
			invalidate();
			setOpen(false);
		},
		onError: (e) => setMsg(e.message),
	});
	if (!enabled) return null;
	return (
		<div className="flex flex-wrap items-center gap-1.5">
			<Dialog open={open} onOpenChange={setOpen}>
				<DialogTrigger asChild>
					<Button size="sm" variant="outline">
						Markup
					</Button>
				</DialogTrigger>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Markup {model.slug}</DialogTitle>
						<DialogDescription>
							Modal input{" "}
							{model.costInputIdr != null
								? `${fmtIdr(model.costInputIdr)} / 1M`
								: "belum diketahui"}
							, jual sekarang {fmtIdr(model.inputPriceIdr)} / 1M.
						</DialogDescription>
					</DialogHeader>
					<Field label="Markup persen di atas modal">
						<Input
							inputMode="decimal"
							value={markup}
							onChange={(e) => setMarkup(e.target.value)}
						/>
					</Field>
					{msg ? <p className="text-sm text-destructive">{msg}</p> : null}
					<DialogFooter>
						<Button variant="outline" onClick={() => setOpen(false)}>
							Batal
						</Button>
						<ConfirmButton
							label="Simpan markup"
							title="Konfirmasi markup model"
							description={`Markup ${model.slug} ${markup}% di atas modal. Harga jual berubah seketika.`}
							confirmLabel="Ya, simpan"
							disabled={update.isPending || markup === ""}
							variant="default"
							onConfirm={() =>
								update.mutate({
									slug: model.slug,
									markupPercent: Number(markup),
								})
							}
						/>
					</DialogFooter>
				</DialogContent>
			</Dialog>
			<ConfirmButton
				label={model.active ? "Nonaktifkan" : "Aktifkan"}
				title={`${model.active ? "Nonaktifkan" : "Aktifkan"} ${model.slug}?`}
				description={
					model.active
						? "Hilang dari katalog, request ditolak."
						: "Tampil lagi di katalog."
				}
				disabled={update.isPending}
				onConfirm={() =>
					update.mutate({ slug: model.slug, active: !model.active })
				}
			/>
		</div>
	);
}

// ---------- Paket ----------

export function PackageForm({ pkg, enabled }: { pkg?: Pkg; enabled: boolean }) {
	const invalidate = useKukerKeyInvalidate();
	const [open, setOpen] = useState(false);
	const [id, setId] = useState(pkg?.id ?? "");
	const [name, setName] = useState(pkg?.name ?? "");
	const [tokens, setTokens] = useState(pkg ? String(pkg.tokens) : "");
	const [price, setPrice] = useState(pkg ? String(pkg.priceIdr) : "");
	const [validDays, setValidDays] = useState(
		pkg ? String(pkg.validDays) : "30",
	);
	const [models, setModels] = useState(pkg?.models.join(", ") ?? "");
	const [active, setActive] = useState(pkg?.active ?? true);
	const [msg, setMsg] = useState("");
	const upsert = api.kukerkey.packageUpsert.useMutation({
		onSuccess: () => {
			invalidate();
			setOpen(false);
		},
		onError: (e) => setMsg(e.message),
	});
	if (!enabled) return null;
	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger asChild>
				<Button size="sm" variant={pkg ? "outline" : "default"}>
					{pkg ? "Ubah paket" : "Paket baru"}
				</Button>
			</DialogTrigger>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>
						{pkg ? `Ubah ${pkg.name}` : "Paket token baru"}
					</DialogTitle>
					<DialogDescription>
						Harga baru tidak mengubah paket yang sudah dibeli.
					</DialogDescription>
				</DialogHeader>
				<div className="grid gap-3 sm:grid-cols-2">
					<Field label="ID paket">
						<Input
							value={id}
							disabled={Boolean(pkg)}
							placeholder="paket-baru"
							onChange={(e) => setId(e.target.value)}
						/>
					</Field>
					<Field label="Nama">
						<Input value={name} onChange={(e) => setName(e.target.value)} />
					</Field>
					<Field label="Token">
						<Input
							inputMode="numeric"
							value={tokens}
							onChange={(e) => setTokens(e.target.value)}
						/>
					</Field>
					<Field label="Harga (Rp)">
						<Input
							inputMode="numeric"
							value={price}
							onChange={(e) => setPrice(e.target.value)}
						/>
					</Field>
					<Field label="Masa berlaku (hari)">
						<Input
							inputMode="numeric"
							value={validDays}
							onChange={(e) => setValidDays(e.target.value)}
						/>
					</Field>
					<Field label="Model (pisah koma)">
						<Input
							value={models}
							placeholder="glm-5.3-flash"
							onChange={(e) => setModels(e.target.value)}
						/>
					</Field>
					<div className="flex items-center gap-2">
						<Switch checked={active} onCheckedChange={setActive} />
						<Label className="text-sm">Aktif dijual</Label>
					</div>
				</div>
				{msg ? <p className="text-sm text-destructive">{msg}</p> : null}
				<DialogFooter>
					<Button variant="outline" onClick={() => setOpen(false)}>
						Batal
					</Button>
					<ConfirmButton
						label="Simpan paket"
						title="Konfirmasi paket"
						description={`Simpan paket ${name || id}: ${fmtNum(Number(tokens) || 0)} token, ${fmtIdr(Number(price) || 0)}, ${validDays} hari, ${active ? "aktif" : "nonaktif"}.`}
						confirmLabel="Ya, simpan"
						disabled={upsert.isPending || !id || !tokens || !price}
						variant="default"
						onConfirm={() =>
							upsert.mutate({
								id,
								name,
								tokens: Number(tokens),
								priceIdr: Number(price),
								validDays: Number(validDays),
								models: models
									.split(",")
									.map((item) => item.trim())
									.filter(Boolean),
								active,
							})
						}
					/>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

// ---------- Provider ----------

const providerStatusLabel = (status: string) =>
	status === "proven_upstream"
		? "Upstream terbukti"
		: status === "key_configured_unproven"
			? "Key terisi, belum terbukti"
			: status === "waiting_provider_key"
				? "Menunggu key provider"
				: status;

export function ProviderActions({
	provider,
	enabled,
}: {
	provider: Provider;
	enabled: boolean;
}) {
	const invalidate = useKukerKeyInvalidate();
	const [priority, setPriority] = useState(String(provider.priority || ""));
	const [msg, setMsg] = useState("");
	const settings = api.kukerkey.providerSettings.useMutation({
		onSuccess: invalidate,
		onError: (e) => setMsg(e.message),
	});
	const provision = api.kukerkey.providerProvision.useMutation({
		onSuccess: () => {
			invalidate();
			setMsg("Channel AxonHub dibuat/diaktifkan.");
		},
		onError: (e) => setMsg(e.message),
	});
	if (!enabled) return null;
	return (
		<div className="flex flex-col gap-1.5">
			<div className="flex flex-wrap items-center gap-1.5">
				<Input
					className="h-8 w-20"
					inputMode="numeric"
					aria-label={`Prioritas ${provider.name}`}
					value={priority}
					onChange={(e) => setPriority(e.target.value)}
				/>
				<Button
					size="sm"
					variant="outline"
					disabled={settings.isPending || !priority}
					onClick={() =>
						settings.mutate({
							slug: provider.slug,
							priority: Number(priority),
						})
					}
				>
					Prioritas
				</Button>
				<ConfirmButton
					label="Buat channel"
					title={`Buat channel AxonHub ${provider.name}?`}
					description={
						provider.keyConfigured
							? `Key ${provider.keyHint} terisi. Channel dibuat dan diaktifkan.`
							: `Key ${provider.keyHint} belum diset. Channel belum bisa dibuat.`
					}
					confirmLabel="Ya, buat channel"
					disabled={provision.isPending}
					onConfirm={() => provision.mutate({ slug: provider.slug })}
				/>
			</div>
			{msg ? (
				<span className="text-xs text-muted-foreground">{msg}</span>
			) : null}
		</div>
	);
}

export { providerStatusLabel };

// ---------- Pembayaran ----------

export function PaymentActions({
	payment,
	enabled,
}: {
	payment: Payment;
	enabled: boolean;
}) {
	const [msg, setMsg] = useState("");
	const invalidate = useKukerKeyInvalidate();
	const check = api.kukerkey.paymentCheck.useMutation({
		onSuccess: (result) => {
			const order = result as {
				order?: { status?: string };
				credited?: boolean;
			};
			setMsg(
				`Status adapter: ${order.order?.status ?? "-"}, saldo ${order.credited ? "sudah terkredit" : "belum terkredit"}.`,
			);
		},
		onError: (e) => setMsg(e.message),
	});
	const markPaid = api.kukerkey.paymentMarkPaid.useMutation({
		onSuccess: () => {
			invalidate();
			setMsg("Ditandai lunas, saldo terkredit sekali.");
		},
		onError: (e) => setMsg(e.message),
	});
	if (!enabled) return null;
	return (
		<div className="flex flex-col gap-1">
			<div className="flex flex-wrap gap-1.5">
				<Button
					size="sm"
					variant="outline"
					disabled={check.isPending}
					onClick={() => check.mutate({ orderId: payment.orderId })}
				>
					Cek status
				</Button>
				{payment.status !== "completed" && (
					<ConfirmButton
						label="Tandai lunas"
						title={`Tandai lunas ${payment.orderId}?`}
						description={`Saldo ${payment.email} +${fmtIdr(payment.amountIdr)}, sekali saja. Pastikan QRIS benar-benar masuk.`}
						confirmLabel="Ya, tandai lunas"
						disabled={markPaid.isPending}
						onConfirm={() =>
							markPaid.mutate({
								orderId: payment.orderId,
								note: "manual dari KukerNet",
							})
						}
					/>
				)}
			</div>
			{msg ? (
				<span className="text-xs text-muted-foreground">{msg}</span>
			) : null}
		</div>
	);
}

// ---------- Tiket ----------

export function TicketActions({
	ticket,
	enabled,
}: {
	ticket: Ticket;
	enabled: boolean;
}) {
	const invalidate = useKukerKeyInvalidate();
	const [open, setOpen] = useState(false);
	const [body, setBody] = useState("");
	const [msg, setMsg] = useState("");
	const reply = api.kukerkey.ticketReply.useMutation({
		onSuccess: () => {
			invalidate();
			setOpen(false);
			setBody("");
		},
		onError: (e) => setMsg(e.message),
	});
	const status = api.kukerkey.ticketStatus.useMutation({
		onSuccess: invalidate,
		onError: (e) => setMsg(e.message),
	});
	if (!enabled) return null;
	return (
		<div className="flex flex-wrap items-center gap-1.5">
			<Dialog open={open} onOpenChange={setOpen}>
				<DialogTrigger asChild>
					<Button size="sm" variant="outline">
						Balas
					</Button>
				</DialogTrigger>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>{ticket.subject}</DialogTitle>
						<DialogDescription>
							Dari {ticket.email} · {fmtDate(ticket.createdAt)}
						</DialogDescription>
					</DialogHeader>
					<div className="flex max-h-64 flex-col gap-2 overflow-y-auto">
						{ticket.messages.map((message, index) => (
							<div
								key={`${message.createdAt}-${index}`}
								className="rounded-md bg-muted p-2 text-sm"
							>
								<p className="text-xs text-muted-foreground">
									{message.author === "admin" ? "Admin" : "Pelanggan"} ·{" "}
									{fmtDate(message.createdAt)}
								</p>
								<p className="whitespace-pre-wrap">{message.body}</p>
							</div>
						))}
					</div>
					<Field label="Balasan admin">
						<Textarea
							value={body}
							onChange={(e) => setBody(e.target.value)}
							rows={4}
						/>
					</Field>
					{msg ? <p className="text-sm text-destructive">{msg}</p> : null}
					<DialogFooter>
						<Button variant="outline" onClick={() => setOpen(false)}>
							Batal
						</Button>
						<Button
							disabled={reply.isPending || !body.trim()}
							onClick={() => reply.mutate({ id: ticket.id, body })}
						>
							Kirim balasan
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
			{ticket.status !== "closed" ? (
				<ConfirmButton
					label="Tutup"
					title="Tutup tiket ini?"
					description="Tiket ditandai selesai."
					disabled={status.isPending}
					onConfirm={() => status.mutate({ id: ticket.id, status: "closed" })}
				/>
			) : (
				<Button
					size="sm"
					variant="outline"
					disabled={status.isPending}
					onClick={() => status.mutate({ id: ticket.id, status: "open" })}
				>
					Buka lagi
				</Button>
			)}
		</div>
	);
}

// ---------- Marketing: kupon + pengumuman ----------

export function MarketingActions({
	data,
	show,
}: {
	data: Dashboard;
	// Tab Marketing aktif: tombol buat hanya untuk tab itu.
	show?: KukerKeyMarketingTab;
}) {
	const invalidate = useKukerKeyInvalidate();
	const [couponOpen, setCouponOpen] = useState(false);
	const [code, setCode] = useState("");
	const [value, setValue] = useState("");
	const [maxRedemptions, setMaxRedemptions] = useState("");
	const [annOpen, setAnnOpen] = useState(false);
	const [title, setTitle] = useState("");
	const [body, setBody] = useState("");
	const [msg, setMsg] = useState("");
	const couponCreate = api.kukerkey.couponCreate.useMutation({
		onSuccess: () => {
			invalidate();
			setCouponOpen(false);
			setCode("");
			setValue("");
		},
		onError: (e) => setMsg(e.message),
	});
	const announcementCreate = api.kukerkey.announcementCreate.useMutation({
		onSuccess: () => {
			invalidate();
			setAnnOpen(false);
			setTitle("");
			setBody("");
		},
		onError: (e) => setMsg(e.message),
	});
	if (!isAdapter(data)) return null;
	return (
		<div className="flex flex-wrap gap-2">
			{(!show || show === "kupon") && (
				<Dialog open={couponOpen} onOpenChange={setCouponOpen}>
					<DialogTrigger asChild>
						<Button size="sm">Kupon baru</Button>
					</DialogTrigger>
					<DialogContent>
						<DialogHeader>
							<DialogTitle>Kupon saldo baru</DialogTitle>
							<DialogDescription>Sekali per akun.</DialogDescription>
						</DialogHeader>
						<div className="grid gap-3 sm:grid-cols-3">
							<Field label="Kode">
								<Input
									value={code}
									placeholder="HEMAT5000"
									onChange={(e) => setCode(e.target.value.toUpperCase())}
								/>
							</Field>
							<Field label="Nilai saldo (Rp)">
								<Input
									inputMode="numeric"
									value={value}
									onChange={(e) => setValue(e.target.value)}
								/>
							</Field>
							<Field label="Maks penebusan (0 = tanpa batas)">
								<Input
									inputMode="numeric"
									value={maxRedemptions}
									onChange={(e) => setMaxRedemptions(e.target.value)}
								/>
							</Field>
						</div>
						{msg ? <p className="text-sm text-destructive">{msg}</p> : null}
						<DialogFooter>
							<Button variant="outline" onClick={() => setCouponOpen(false)}>
								Batal
							</Button>
							<ConfirmButton
								label="Buat kupon"
								title="Konfirmasi kupon"
								description={`Kupon ${code} senilai ${fmtIdr(Number(value) || 0)}${maxRedemptions ? `, maks ${maxRedemptions} penebusan` : ""}.`}
								confirmLabel="Ya, buat"
								disabled={couponCreate.isPending || !code || !value}
								variant="default"
								onConfirm={() =>
									couponCreate.mutate({
										code,
										valueIdr: Number(value),
										maxRedemptions: Number(maxRedemptions) || 0,
									})
								}
							/>
						</DialogFooter>
					</DialogContent>
				</Dialog>
			)}
			{(!show || show === "pengumuman") && (
				<Dialog open={annOpen} onOpenChange={setAnnOpen}>
					<DialogTrigger asChild>
						<Button size="sm" variant="outline">
							Pengumuman baru
						</Button>
					</DialogTrigger>
					<DialogContent>
						<DialogHeader>
							<DialogTitle>Pengumuman baru</DialogTitle>
							<DialogDescription>Tampil ke pelanggan.</DialogDescription>
						</DialogHeader>
						<div className="flex flex-col gap-3">
							<Field label="Judul">
								<Input
									value={title}
									onChange={(e) => setTitle(e.target.value)}
								/>
							</Field>
							<Field label="Isi">
								<Textarea
									value={body}
									rows={4}
									onChange={(e) => setBody(e.target.value)}
								/>
							</Field>
						</div>
						{msg ? <p className="text-sm text-destructive">{msg}</p> : null}
						<DialogFooter>
							<Button variant="outline" onClick={() => setAnnOpen(false)}>
								Batal
							</Button>
							<Button
								disabled={announcementCreate.isPending || !title || !body}
								onClick={() => announcementCreate.mutate({ title, body })}
							>
								Terbitkan
							</Button>
						</DialogFooter>
					</DialogContent>
				</Dialog>
			)}
		</div>
	);
}

export function CouponToggle({
	code,
	active,
	enabled,
}: {
	code: string;
	active: boolean;
	enabled: boolean;
}) {
	const invalidate = useKukerKeyInvalidate();
	const toggle = api.kukerkey.couponStatus.useMutation({
		onSuccess: invalidate,
	});
	if (!enabled) return null;
	return (
		<Button
			size="sm"
			variant="outline"
			disabled={toggle.isPending}
			onClick={() => toggle.mutate({ code, active: !active })}
		>
			{active ? "Nonaktifkan" : "Aktifkan"}
		</Button>
	);
}

export function AnnouncementToggle({
	id,
	active,
	enabled,
}: {
	id: string;
	active: boolean;
	enabled: boolean;
}) {
	const invalidate = useKukerKeyInvalidate();
	const toggle = api.kukerkey.announcementStatus.useMutation({
		onSuccess: invalidate,
	});
	if (!enabled || !id) return null;
	return (
		<Button
			size="sm"
			variant="outline"
			disabled={toggle.isPending}
			onClick={() => toggle.mutate({ id, active: !active })}
		>
			{active ? "Sembunyikan" : "Tampilkan"}
		</Button>
	);
}

// ---------- Playground ----------

export function PlaygroundSection({ data }: { data: Dashboard }) {
	const models = (data.models ?? []).filter((model) => model.active);
	const [model, setModel] = useState(
		models.find((m) => m.slug === "glm-5.3-flash")?.slug ??
			models[0]?.slug ??
			"",
	);
	const [system, setSystem] = useState("");
	const [prompt, setPrompt] = useState("");
	const [temperature, setTemperature] = useState("0.7");
	const [maxTokens, setMaxTokens] = useState("512");
	const [result, setResult] = useState<{
		content: string;
		promptTokens: number;
		completionTokens: number;
		costIdr: number;
		sellIdr: number;
		latencyMs: number;
	} | null>(null);
	const [msg, setMsg] = useState("");
	const invalidate = useKukerKeyInvalidate();
	const chat = api.kukerkey.playgroundChat.useMutation({
		onSuccess: (value) => {
			setResult(value);
			setMsg("");
			invalidate();
		},
		onError: (e) => setMsg(e.message),
	});
	if (!isAdapter(data)) {
		return (
			<Card>
				<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
					<CardTitle>Playground</CardTitle>
					<CardDescription>
						Adapter belum tersambung. Sambungkan di Pengaturan.
					</CardDescription>
				</CardHeader>
			</Card>
		);
	}
	const selected = model || models[0]?.slug || "";
	return (
		<div className="flex flex-col gap-4">
			<Card>
				<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
					<CardTitle>Playground</CardTitle>
					<CardDescription>
						Biaya owner, saldo pelanggan tidak bergerak.
						{data.settings && !data.settings.playgroundConfigured
							? " Key playground belum diset (KUKERKEY_PLAYGROUND_AXONHUB_KEY)."
							: ""}
					</CardDescription>
				</CardHeader>
				<CardContent className="flex flex-col gap-3 p-4 pt-0 sm:p-6 sm:pt-0">
					<div className="grid gap-3 sm:grid-cols-3">
						<Field label="Model">
							<select
								className="h-9 min-w-0 rounded-md border bg-background px-2 text-sm"
								value={selected}
								onChange={(e) => setModel(e.target.value)}
							>
								{models.map((item) => (
									<option key={item.slug} value={item.slug}>
										{item.slug}
										{item.isFree ? " (gratis)" : ""}
									</option>
								))}
							</select>
						</Field>
						<Field label="Temperature">
							<Input
								inputMode="decimal"
								value={temperature}
								onChange={(e) => setTemperature(e.target.value)}
							/>
						</Field>
						<Field label="Max tokens">
							<Input
								inputMode="numeric"
								value={maxTokens}
								onChange={(e) => setMaxTokens(e.target.value)}
							/>
						</Field>
					</div>
					<Field label="System prompt (opsional)">
						<Textarea
							value={system}
							rows={2}
							onChange={(e) => setSystem(e.target.value)}
						/>
					</Field>
					<Field label="Pesan">
						<Textarea
							value={prompt}
							rows={4}
							placeholder="Tulis pesan uji"
							onChange={(e) => setPrompt(e.target.value)}
						/>
					</Field>
					<div>
						<Button
							disabled={chat.isPending || !selected || !prompt.trim()}
							onClick={() =>
								chat.mutate({
									model: selected,
									messages: [
										...(system.trim()
											? [{ role: "system" as const, content: system }]
											: []),
										{ role: "user" as const, content: prompt },
									],
									temperature: Number(temperature),
									maxTokens: Number(maxTokens),
								})
							}
						>
							{chat.isPending ? "Mengirim..." : "Kirim"}
						</Button>
					</div>
					{msg ? <p className="text-sm text-destructive">{msg}</p> : null}
					{result ? (
						<div className="flex flex-col gap-2">
							<Separator />
							<p className="whitespace-pre-wrap text-sm">{result.content}</p>
							<p className="text-xs text-muted-foreground">
								Token masuk {fmtNum(result.promptTokens)}, keluar{" "}
								{fmtNum(result.completionTokens)} · modal{" "}
								{fmtIdrPrecise(result.costIdr)} · harga jual setara{" "}
								{fmtIdrPrecise(result.sellIdr)} · {fmtNum(result.latencyMs)} ms
							</p>
						</div>
					) : null}
				</CardContent>
			</Card>
		</div>
	);
}

// ---------- Kuota gratis ----------

export function FreeQuotaSection({ data }: { data: Dashboard }) {
	const invalidate = useKukerKeyInvalidate();
	const freeQuota = data.freeQuota;
	const [enabled, setEnabled] = useState(freeQuota?.config.enabled ?? true);
	const [dailyTokens, setDailyTokens] = useState(
		String(freeQuota?.config.dailyTokens ?? 1_000_000),
	);
	const [trialDays, setTrialDays] = useState(
		String(freeQuota?.config.trialDays ?? 3),
	);
	const [msg, setMsg] = useState("");
	const update = api.kukerkey.freeQuotaUpdate.useMutation({
		onSuccess: () => {
			invalidate();
			setMsg("Kuota gratis tersimpan di adapter.");
		},
		onError: (e) => setMsg(e.message),
	});
	if (!freeQuota) {
		return (
			<Card>
				<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
					<CardTitle>Kuota Token Gratis</CardTitle>
					<CardDescription>
						Adapter belum tersambung. Sambungkan di Pengaturan.
					</CardDescription>
				</CardHeader>
			</Card>
		);
	}
	const eligible = freeQuota.users.filter((user) => user.eligible);
	return (
		<div className="flex flex-col gap-4">
			<div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
				<StatCard
					label="Kuota harian"
					value={`${fmtNum(freeQuota.config.dailyTokens)} token`}
					hint={freeQuota.config.enabled ? "aktif" : "mati"}
				/>
				<StatCard
					label="Masa trial"
					value={`${fmtNum(freeQuota.config.trialDays)} hari`}
					hint="sejak daftar, tidak terakumulasi"
				/>
				<StatCard
					label="Pengguna dalam trial"
					value={fmtNum(eligible.length)}
				/>
				<StatCard
					label="Terpakai hari ini"
					value={`${fmtNum(eligible.reduce((sum, user) => sum + user.usedToday, 0))} token`}
				/>
			</div>
			<Card>
				<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
					<CardTitle>Aturan kuota gratis</CardTitle>
					<CardDescription>
						Urutan: model Rp0 → kuota gratis → paket → saldo.
					</CardDescription>
				</CardHeader>
				<CardContent className="flex flex-col gap-3 p-4 pt-0 sm:p-6 sm:pt-0">
					<div className="grid gap-3 sm:grid-cols-3">
						<div className="flex items-center gap-2">
							<Switch checked={enabled} onCheckedChange={setEnabled} />
							<Label className="text-sm">Kuota gratis aktif</Label>
						</div>
						<Field label="Token per hari">
							<Input
								inputMode="numeric"
								value={dailyTokens}
								onChange={(e) => setDailyTokens(e.target.value)}
							/>
						</Field>
						<Field label="Hari trial sejak daftar">
							<Input
								inputMode="numeric"
								value={trialDays}
								onChange={(e) => setTrialDays(e.target.value)}
							/>
						</Field>
					</div>
					<div>
						<ConfirmButton
							label="Simpan aturan"
							title="Konfirmasi kuota gratis"
							description={`Kuota ${enabled ? "aktif" : "mati"}, ${fmtNum(Number(dailyTokens) || 0)} token per hari selama ${trialDays} hari sejak daftar.`}
							confirmLabel="Ya, simpan"
							disabled={update.isPending}
							variant="default"
							onConfirm={() =>
								update.mutate({
									enabled,
									dailyTokens: Number(dailyTokens),
									trialDays: Number(trialDays),
								})
							}
						/>
					</div>
					{msg ? <p className="text-sm text-muted-foreground">{msg}</p> : null}
				</CardContent>
			</Card>
			<Card>
				<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
					<CardTitle>Pengguna</CardTitle>
				</CardHeader>
				<CardContent className="p-0">
					<div className="overflow-x-auto">
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Pengguna</TableHead>
									<TableHead>Status</TableHead>
									<TableHead className="text-right">Terpakai</TableHead>
									<TableHead className="text-right">Sisa</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{freeQuota.users.map((user) => (
									<TableRow key={user.id}>
										<TableCell className="max-w-52 truncate font-medium">
											{user.name || user.email}
											<span className="block truncate text-xs font-normal text-muted-foreground">
												{user.email} · daftar {fmtDate(user.createdAt)}
											</span>
										</TableCell>
										<TableCell>
											<Badge variant={user.eligible ? "default" : "outline"}>
												{user.eligible
													? `Trial, sisa ${user.daysLeft} hari`
													: "Di luar trial"}
											</Badge>
										</TableCell>
										<TableCell className="text-right">
											{fmtNum(user.usedToday)}
										</TableCell>
										<TableCell className="min-w-28 text-right">
											{fmtNum(user.remainingToday)}
											<span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-muted">
												<span
													className="block h-full rounded-full bg-emerald-500"
													style={{
														width: `${freeQuota.config.dailyTokens > 0 ? Math.min(100, (user.remainingToday / freeQuota.config.dailyTokens) * 100) : 0}%`,
													}}
												/>
											</span>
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

// ---------- Monitor ----------

const healthLabel = (health: string) =>
	health === "online"
		? "Online"
		: health === "degraded"
			? "Degraded"
			: health === "down"
				? "Down"
				: "Belum ada trafik";

const fmtAgo = (value: string) => {
	const diff = Date.now() - new Date(value).getTime();
	if (!value || Number.isNaN(diff)) return "";
	const min = Math.max(0, Math.floor(diff / 60000));
	if (min < 1) return "baru saja";
	if (min < 60) return `${min} menit yang lalu`;
	const jam = Math.floor(min / 60);
	if (jam < 24) return `${jam} jam yang lalu`;
	return `${Math.floor(jam / 24)} hari yang lalu`;
};

export function MonitorSection({ data }: { data: Dashboard }) {
	const monitor = data.monitor;
	if (!monitor) {
		return (
			<Card>
				<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
					<CardTitle>Monitor Model</CardTitle>
					<CardDescription>
						Adapter belum tersambung. Sambungkan di Pengaturan.
					</CardDescription>
				</CardHeader>
			</Card>
		);
	}
	const active = monitor.models
		.filter((model) => model.requests7d > 0)
		.sort((a, b) => b.requests7d - a.requests7d);
	const idle = monitor.models.length - active.length;
	return (
		<div className="flex min-w-0 flex-col gap-4">
			<PartError message={data.errors.adapter} />
			<div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
				<StatCard
					icon={Server}
					label="AxonHub"
					value={monitor.gatewayStatus === "ok" ? "Sehat" : "Tidak terjangkau"}
				/>
				<StatCard
					icon={Network}
					label="Channel"
					value={fmtNum(monitor.channels.length)}
				/>
				<StatCard
					icon={Activity}
					label="Model online"
					value={fmtNum(active.filter((m) => m.health === "online").length)}
					hint="dari log 7 hari"
				/>
				<StatCard
					icon={TriangleAlert}
					label="Model bermasalah"
					value={fmtNum(
						active.filter((m) => m.health === "degraded" || m.health === "down")
							.length,
					)}
					hint={`${fmtNum(idle)} belum ada trafik`}
				/>
			</div>
			<KukerKeyMonitorChart
				series={data.analytics?.series ?? []}
				logs={data.logs ?? []}
			/>
			{monitor.channelsError ? (
				<PartError
					message={`Channel AxonHub belum terbaca: ${monitor.channelsError}`}
				/>
			) : null}
			<Card>
				<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
					<CardTitle>Channel AxonHub</CardTitle>
					<CardDescription>
						{fmtNum(monitor.channels.length)} channel.
					</CardDescription>
				</CardHeader>
				<CardContent className="p-0">
					<div className="flex flex-col divide-y">
						{monitor.channels.map((channel) => (
							<div
								key={channel.id}
								className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 p-4"
							>
								<div className="min-w-0 flex-1">
									<p className="flex items-center gap-2 font-medium">
										<StatusDot
											tone={channel.status === "enabled" ? "green" : "gray"}
										/>
										<span className="truncate" title={channel.name}>
											{channel.name}
										</span>
									</p>
									<p
										className="truncate pl-4 text-xs text-muted-foreground"
										title={channel.baseUrl}
									>
										{channel.baseUrl}
									</p>
								</div>
								<span className="text-sm text-muted-foreground">
									{fmtNum(channel.models.length)} model
								</span>
								<Badge
									className="shrink-0"
									variant={channel.status === "enabled" ? "default" : "outline"}
								>
									{channel.status}
								</Badge>
							</div>
						))}
						{monitor.channels.length === 0 && (
							<p className="p-4 text-sm text-muted-foreground">
								Belum ada channel terbaca dari AxonHub.
							</p>
						)}
					</div>
				</CardContent>
			</Card>
			<Card>
				<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
					<CardTitle>Kesehatan model</CardTitle>
					<CardDescription>
						Hanya model dengan request 7 hari terakhir. {fmtNum(idle)} model
						belum ada trafik disembunyikan.
					</CardDescription>
				</CardHeader>
				<CardContent className="p-0">
					<div className="flex flex-col divide-y">
						{active.map((model) => {
							const success =
								model.errorRate7d != null
									? Math.max(0, 100 - model.errorRate7d * 100)
									: null;
							return (
								<div
									key={model.slug}
									className="flex min-w-0 flex-col gap-2 p-4"
								>
									<div className="flex min-w-0 flex-wrap items-center gap-2">
										<StatusDot
											tone={
												model.health === "online"
													? "green"
													: model.health === "degraded"
														? "yellow"
														: model.health === "down"
															? "red"
															: "gray"
											}
										/>
										<span
											className="min-w-0 flex-1 break-all font-medium"
											title={model.slug}
										>
											{model.slug}
										</span>
										{model.providers[0] && (
											<Badge className="shrink-0" variant="secondary">
												<StatusDot
													tone={model.health === "online" ? "green" : "gray"}
												/>{" "}
												{model.providers[0]}
											</Badge>
										)}
										<Badge
											className="shrink-0"
											variant={
												model.health === "online"
													? "default"
													: model.health === "down"
														? "destructive"
														: "outline"
											}
										>
											{healthLabel(model.health)}
										</Badge>
									</div>
									<p className="pl-4 text-xs leading-5 text-muted-foreground">
										{model.providers.join(", ") || "-"} ·{" "}
										{fmtNum(model.requests7d)} request · error{" "}
										{model.errorRate7d != null
											? `${(model.errorRate7d * 100).toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`
											: "-"}
										{success != null
											? ` · berhasil ${success.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`
											: ""}
										{model.avgLatencyMs != null
											? ` · latensi ${fmtNum(model.avgLatencyMs)} ms`
											: ""}
										{model.lastAt
											? ` · terakhir: ${model.lastSource || model.providers[0] || "-"}, ${fmtAgo(model.lastAt)}`
											: ""}
									</p>
									<div
										className="flex items-end gap-[2px] pl-4"
										title="Uptime 24 jam terakhir, per jam"
									>
										{(model.buckets24h.length
											? model.buckets24h
											: Array.from({ length: 24 }, () => ({
													requests: 0,
													errors: 0,
												}))
										).map((b, i) => (
											<span
												key={i}
												title={`${23 - i} jam lalu: ${b.requests} request, ${b.errors} error`}
												className={`h-5 w-1.5 rounded-sm ${b.requests === 0 ? "bg-zinc-500/30" : b.errors === 0 ? "bg-emerald-500" : b.errors >= b.requests ? "bg-red-500" : "bg-amber-500"}`}
											/>
										))}
									</div>
								</div>
							);
						})}
						{active.length === 0 && (
							<p className="p-4 text-sm text-muted-foreground">
								Belum ada request 7 hari terakhir. Model muncul di sini setelah
								request masuk log.
							</p>
						)}
					</div>
				</CardContent>
			</Card>
		</div>
	);
}

// ---------- Pengaturan sistem adapter ----------

export function AdapterSettingsSection({
	data,
	tab,
}: {
	data: Dashboard;
	// umum: katalog dan harga. payment: pembayaran dan playground.
	tab?: KukerKeyPengaturanTab;
}) {
	const invalidate = useKukerKeyInvalidate();
	const settings = data.settings;
	const [markup, setMarkup] = useState(
		String(settings?.defaultMarkupPercent ?? 20),
	);
	const [msg, setMsg] = useState("");
	const update = api.kukerkey.settingsUpdate.useMutation({
		onSuccess: () => {
			invalidate();
			setMsg("Pengaturan adapter tersimpan.");
		},
		onError: (e) => setMsg(e.message),
	});
	const sync = api.kukerkey.modelSyncFromUpstream.useMutation({
		onSuccess: () => {
			invalidate();
			setMsg("Katalog tersinkron.");
		},
		onError: (e) => setMsg(e.message),
	});
	if (!settings) return null;
	return (
		<div className="flex flex-col gap-4">
			<p className="text-sm text-muted-foreground">{settings.boundary}</p>
			<div
				className={tab ? "grid max-w-3xl gap-4" : "grid gap-4 xl:grid-cols-2"}
			>
				{tab !== "payment" && (
					<Card>
						<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
							<CardTitle>Katalog dan harga jual</CardTitle>
							<CardDescription>
								{settings.catalog.source}
								{settings.catalog.generatedAt
									? ` · ${fmtDate(settings.catalog.generatedAt)}`
									: ""}{" "}
								· {fmtNum(settings.catalog.activeModels)}/
								{fmtNum(settings.catalog.models)} aktif ·{" "}
								{fmtNum(settings.catalog.missingCost)} tanpa modal (tidak
								dijual).
							</CardDescription>
						</CardHeader>
						<CardContent className="flex flex-col gap-3 p-4 pt-0 sm:p-6 sm:pt-0">
							<Field label="Markup bawaan persen di atas modal">
								<Input
									inputMode="decimal"
									value={markup}
									onChange={(e) => setMarkup(e.target.value)}
								/>
							</Field>
							<div className="flex flex-wrap gap-2">
								<ConfirmButton
									label="Simpan markup"
									title="Konfirmasi markup bawaan"
									description={`Harga jual = modal + ${markup}%, kecuali markup sendiri.`}
									confirmLabel="Ya, simpan"
									disabled={update.isPending}
									variant="default"
									onConfirm={() =>
										update.mutate({ defaultMarkupPercent: Number(markup) })
									}
								/>
								<ConfirmButton
									label="Sinkron katalog modal"
									title="Sinkron katalog dari upstream?"
									description="Modal dari upstream legacy (baca-saja), harga jual dihitung ulang. Tidak ada tulis ke SumoRouter."
									confirmLabel="Ya, sinkron"
									disabled={sync.isPending}
									onConfirm={() =>
										sync.mutate({ markupPercent: Number(markup) })
									}
								/>
							</div>
							{msg ? (
								<p className="text-sm text-muted-foreground">{msg}</p>
							) : null}
						</CardContent>
					</Card>
				)}
				{tab !== "umum" && (
					<Card>
						<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
							<CardTitle>Pembayaran dan playground</CardTitle>
						</CardHeader>
						<CardContent className="flex flex-col p-4 pt-0 sm:p-6 sm:pt-0">
							<SettingLine
								label="QRIS Sumopod"
								value={
									settings.payment.configured
										? `${settings.payment.environment} tersambung`
										: "Belum dikonfigurasi di adapter"
								}
							/>
							<Separator />
							<SettingLine
								label="Top up"
								value={`${fmtIdr(settings.payment.minTopupIdr)} sampai ${fmtIdr(settings.payment.maxTopupIdr)}`}
							/>
							<Separator />
							<SettingLine
								label="Playground"
								value={
									settings.playgroundConfigured
										? "Key playground terisi"
										: "Key playground belum diset"
								}
							/>
							<Separator />
							<SettingLine
								label="Kuota gratis"
								value={`${settings.freeQuota.enabled ? "Aktif" : "Mati"}, ${fmtNum(settings.freeQuota.dailyTokens)} token/hari, ${fmtNum(settings.freeQuota.trialDays)} hari`}
							/>
						</CardContent>
					</Card>
				)}
			</div>
		</div>
	);
}

function SettingLine({ label, value }: { label: string; value: string }) {
	return (
		<div className="flex items-center justify-between gap-3 py-2.5">
			<span className="text-sm">{label}</span>
			<span className="min-w-0 truncate text-right text-sm text-muted-foreground">
				{value}
			</span>
		</div>
	);
}
