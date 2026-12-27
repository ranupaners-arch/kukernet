import type { inferRouterOutputs } from "@trpc/server";
import {
	Activity,
	Network,
	Pencil,
	RefreshCw,
	Server,
	TriangleAlert,
} from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import type { AppRouter } from "@/server/api/root";
import {
	KukerEmpty,
	KukerField,
	KukerSearch,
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
import { Checkbox } from "~/components/ui/checkbox";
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
import {
	fmtAgo,
	fmtDate,
	fmtDateOnly,
	fmtIdr,
	fmtIdrPrecise,
	fmtNum,
} from "~/lib/kuker-format";
import type {
	KukerKeyMarketingTab,
	KukerKeyPengaturanTab,
} from "~/lib/kuker-sections";
import { api } from "~/utils/api";
import { KukerKeyMonitorChart } from "./kuker-charts";
import { PartError, StatCard, StatusDot } from "./kukerkey-extra";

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
	return <KukerField label={label}>{children}</KukerField>;
}

export function ConfirmButton({
	label,
	title,
	description,
	confirmLabel,
	disabled,
	variant,
	destructive,
	onConfirm,
}: {
	label: string;
	title: string;
	description: string;
	confirmLabel?: string;
	disabled?: boolean;
	variant?: "default" | "outline" | "destructive" | "secondary" | "ghost";
	destructive?: boolean;
	onConfirm: () => Promise<unknown> | unknown;
}) {
	const [open, setOpen] = useState(false);
	const [pending, setPending] = useState(false);
	return (
		<AlertDialog
			open={open}
			onOpenChange={(next) => {
				if (!pending) setOpen(next);
			}}
		>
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
					<AlertDialogCancel disabled={pending}>Batal</AlertDialogCancel>
					<AlertDialogAction
						variant={destructive ? "destructive" : "default"}
						disabled={pending}
						onClick={async (e) => {
							e.preventDefault();
							setPending(true);
							try {
								await onConfirm();
								setOpen(false);
							} finally {
								setPending(false);
							}
						}}
					>
						{pending ? "Memproses..." : (confirmLabel ?? label)}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}

// Konfirmasi untuk form native: submit form mengisi nilai, dialog ini
// yang menjalankan mutasi setelah disetujui.
export function PendingConfirm({
	open,
	title,
	description,
	confirmLabel,
	destructive,
	pending,
	onCancel,
	onConfirm,
}: {
	open: boolean;
	title: string;
	description: string;
	confirmLabel: string;
	destructive?: boolean;
	pending?: boolean;
	onCancel: () => void;
	onConfirm: () => Promise<unknown> | unknown;
}) {
	return (
		<AlertDialog
			open={open}
			onOpenChange={(next) => {
				if (!next && !pending) onCancel();
			}}
		>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>{title}</AlertDialogTitle>
					<AlertDialogDescription>{description}</AlertDialogDescription>
				</AlertDialogHeader>
				<AlertDialogFooter>
					<AlertDialogCancel disabled={pending} onClick={onCancel}>
						Batal
					</AlertDialogCancel>
					<AlertDialogAction
						variant={destructive ? "destructive" : "default"}
						disabled={pending}
						onClick={async (e) => {
							e.preventDefault();
							await onConfirm();
						}}
					>
						{pending ? "Memproses..." : confirmLabel}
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
	const [pending, setPending] = useState<{
		delta: number;
		note: string;
	} | null>(null);
	const [msg, setMsg] = useState("");
	const credit = api.kukerkey.userCredit.useMutation({
		onSuccess: () => {
			invalidate();
			setPending(null);
			setOpen(false);
		},
		onError: (e) => setMsg(e.message),
	});
	const status = api.kukerkey.userStatus.useMutation({
		onSuccess: invalidate,
		onError: (e) => setMsg(e.message),
	});
	if (!enabled) return null;
	return (
		<div className="flex flex-wrap items-center gap-1.5">
			<Dialog open={open} onOpenChange={setOpen}>
				<DialogTrigger asChild>
					<Button size="sm" variant="outline">
						Saldo
					</Button>
				</DialogTrigger>
				<DialogContent onOpenAutoFocus={(e) => e.preventDefault()}>
					<DialogHeader>
						<DialogTitle>Ubah saldo {user.name || user.email}</DialogTitle>
						<DialogDescription>
							Saldo {fmtIdr(user.balanceIdr)}. Positif menambah, negatif
							mengurangi.
						</DialogDescription>
					</DialogHeader>
					<form
						className="flex flex-col gap-3"
						onSubmit={(e) => {
							e.preventDefault();
							const form = new FormData(e.currentTarget);
							const delta = Number(
								String(form.get("amount") ?? "").replace(/[^\d-]/g, ""),
							);
							if (!delta) {
								setMsg("Isi jumlah selain 0.");
								return;
							}
							setMsg("");
							setPending({ delta, note: String(form.get("note") ?? "") });
						}}
					>
						<Field label="Jumlah (Rp, negatif untuk mengurangi)">
							<Input
								name="amount"
								type="number"
								required
								placeholder="contoh 10000 atau -5000"
							/>
						</Field>
						<Field label="Catatan">
							<Input name="note" placeholder="alasan penyesuaian" />
						</Field>
						{msg ? <p className="text-sm text-destructive">{msg}</p> : null}
						<DialogFooter className="sticky bottom-0 -mx-6 -mb-6 border-t bg-background px-6 py-4">
							<Button
								type="button"
								variant="outline"
								onClick={() => setOpen(false)}
							>
								Batal
							</Button>
							<Button type="submit" disabled={credit.isPending}>
								Simpan saldo
							</Button>
						</DialogFooter>
					</form>
				</DialogContent>
			</Dialog>
			<PendingConfirm
				open={pending !== null}
				title="Konfirmasi perubahan saldo"
				description={
					pending
						? `${pending.delta >= 0 ? "Tambah" : "Kurangi"} saldo ${user.email} sebesar ${fmtIdr(Math.abs(pending.delta))}${pending.note ? ` dengan catatan "${pending.note}"` : ""}. Saldo baru ${fmtIdr(user.balanceIdr + pending.delta)}.`
						: ""
				}
				confirmLabel="Ya, ubah saldo"
				onCancel={() => setPending(null)}
				pending={credit.isPending}
				destructive={pending !== null && pending.delta < 0}
				onConfirm={async () => {
					if (pending)
						await credit.mutateAsync({
							userId: user.id,
							deltaIdr: pending.delta,
							note: pending.note,
						});
				}}
			/>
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
				destructive={!user.disabled}
				confirmLabel={user.disabled ? "Ya, aktifkan" : "Ya, nonaktifkan"}
				onConfirm={async () => {
					await status.mutateAsync({
						userId: user.id,
						disabled: !user.disabled,
					});
				}}
			/>
			{msg ? <span className="text-xs text-destructive">{msg}</span> : null}
		</div>
	);
}

// ---------- Model: markup massal, edit harga, aktif (pola SumoRouter) ----------

const marginPercent = (sell: number, cost: number | null) =>
	cost == null || cost === 0 ? null : Math.round((sell / cost - 1) * 100);

const marginText = (sell: number, cost: number | null) => {
	const margin = marginPercent(sell, cost);
	return margin == null ? null : `${margin > 0 ? "+" : ""}${margin}%`;
};

export function ModelToolbar({
	models,
	enabled,
}: {
	models: Model[];
	enabled: boolean;
}) {
	const invalidate = useKukerKeyInvalidate();
	const [open, setOpen] = useState(false);
	const [percent, setPercent] = useState("20");
	const [onlyUnpriced, setOnlyUnpriced] = useState(false);
	const [confirmMarkup, setConfirmMarkup] = useState(false);
	const [msg, setMsg] = useState("");
	const [err, setErr] = useState("");
	const refresh = api.kukerkey.modelSyncFromUpstream.useMutation({
		onSuccess: () => {
			invalidate();
			setErr("");
			setMsg("Model diperbarui.");
			toast.success("Model diperbarui.");
		},
		onError: (e) => setErr(e.message),
	});
	const markup = api.kukerkey.modelMarkup.useMutation({
		onSuccess: (data) => {
			invalidate();
			setOpen(false);
			setErr("");
			const updated = (data as { updated?: number } | null)?.updated;
			const text =
				updated != null
					? `${fmtNum(updated)} model diperbarui.`
					: "Markup diterapkan.";
			setMsg(text);
			toast.success(text);
			setConfirmMarkup(false);
		},
		onError: (e) => setErr(e.message),
	});
	if (!enabled) return null;
	const percentValue = Number(percent);
	const eligible = models.filter(
		(model) =>
			model.active &&
			!model.isFree &&
			model.costInputIdr != null &&
			model.costOutputIdr != null &&
			(!onlyUnpriced ||
				(model.inputPriceIdr === 0 && model.outputPriceIdr === 0)),
	).length;
	return (
		<div className="flex flex-col items-end gap-1.5">
			<div className="flex flex-wrap items-center justify-end gap-2">
				<Button
					variant="outline"
					disabled={refresh.isPending}
					onClick={() => refresh.mutate({})}
				>
					<RefreshCw className={refresh.isPending ? "animate-spin" : ""} />
					Perbarui model
				</Button>
				<Dialog
					open={open}
					onOpenChange={(next) => {
						setOpen(next);
						if (!next) setConfirmMarkup(false);
					}}
				>
					<DialogTrigger asChild>
						<Button>Atur markup</Button>
					</DialogTrigger>
					<DialogContent onOpenAutoFocus={(e) => e.preventDefault()}>
						<DialogHeader>
							<DialogTitle>Atur markup</DialogTitle>
						</DialogHeader>
						<form
							className="flex flex-col gap-3"
							onSubmit={(e) => {
								e.preventDefault();
								if (
									!Number.isFinite(percentValue) ||
									percentValue < -100 ||
									percentValue > 10000
								) {
									setErr("Markup harus -100 sampai 10.000 persen.");
									return;
								}
								setErr("");
								if (!confirmMarkup) {
									setConfirmMarkup(true);
									return;
								}
								markup.mutate({ percent: percentValue, onlyUnpriced });
							}}
						>
							<Field label="Markup (%)">
								<Input
									type="number"
									required
									min={-100}
									max={10000}
									step="any"
									value={percent}
									onChange={(e) => {
										setPercent(e.target.value);
										setConfirmMarkup(false);
									}}
								/>
							</Field>
							<div className="flex items-center gap-2">
								<Checkbox
									id="only-unpriced"
									checked={onlyUnpriced}
									onCheckedChange={(checked) => {
										setOnlyUnpriced(checked === true);
										setConfirmMarkup(false);
									}}
								/>
								<Label htmlFor="only-unpriced">
									Hanya model yang belum ada harganya
								</Label>
							</div>
							<p className="text-sm text-muted-foreground">
								Harga jual = modal{" "}
								{Number.isFinite(percentValue) && percentValue < 0
									? `- ${Math.abs(percentValue)}%`
									: `+ ${Number.isFinite(percentValue) ? percentValue : 0}%`}
								, {fmtNum(eligible)} model aktif berbayar.
							</p>
							{confirmMarkup ? (
								<p className="rounded-lg bg-muted p-3 text-sm">
									Markup {percentValue}% akan diterapkan ke {fmtNum(eligible)}{" "}
									model aktif berbayar
									{onlyUnpriced ? " yang belum ada harganya" : ""}. Harga jual
									model tersebut berubah. Lanjutkan?
								</p>
							) : null}
							{err ? <p className="text-sm text-destructive">{err}</p> : null}
							<DialogFooter className="sticky bottom-0 -mx-6 -mb-6 border-t bg-background px-6 py-4">
								<Button
									type="button"
									variant="outline"
									onClick={() => setOpen(false)}
								>
									Batal
								</Button>
								<Button type="submit" disabled={markup.isPending}>
									{markup.isPending
										? "Memproses..."
										: confirmMarkup
											? "Ya, terapkan markup"
											: "Terapkan"}
								</Button>
							</DialogFooter>
						</form>
					</DialogContent>
				</Dialog>
			</div>
			{msg ? <p className="text-sm text-muted-foreground">{msg}</p> : null}
			{err && !open ? <p className="text-sm text-destructive">{err}</p> : null}
		</div>
	);
}

export function ModelActiveSwitch({
	model,
	enabled,
}: {
	model: Model;
	enabled: boolean;
}) {
	const utils = api.useUtils();
	const invalidate = useKukerKeyInvalidate();
	const [err, setErr] = useState("");
	// Optimistic: switch bergerak seketika saat diklik. Tanpa ini switch
	// controlled menunggu mutasi + refetch selesai, di HP terlihat tidak
	// bisa diklik walau server sudah mengubahnya.
	const update = api.kukerkey.modelUpdate.useMutation({
		onMutate: async (input) => {
			const active = input.active ?? model.active;
			setErr("");
			await utils.kukerkey.dashboard.cancel({ part: "model" });
			const previous = utils.kukerkey.dashboard.getData({
				part: "model",
			});
			utils.kukerkey.dashboard.setData({ part: "model" }, (old) =>
				old
					? {
							...old,
							models:
								old.models?.map((m) =>
									m.slug === model.slug ? { ...m, active } : m,
								) ?? null,
						}
					: old,
			);
			return { previous };
		},
		onError: (e, _input, context) => {
			if (context?.previous) {
				utils.kukerkey.dashboard.setData({ part: "model" }, context.previous);
			}
			setErr(e.message);
		},
		onSuccess: () => invalidate(),
	});
	const unpriced =
		!model.isFree && model.inputPriceIdr === 0 && model.outputPriceIdr === 0;
	return (
		<span className="flex flex-col gap-1">
			<Switch
				checked={model.active}
				disabled={!enabled || update.isPending || (!model.active && unpriced)}
				title={
					!model.active && unpriced
						? "Harga jual masih 0, atur harga dulu"
						: undefined
				}
				aria-label={`Aktif ${model.slug}`}
				onCheckedChange={(active) =>
					update.mutate({ slug: model.slug, active })
				}
			/>
			{err ? <span className="text-xs text-destructive">{err}</span> : null}
		</span>
	);
}

const selectCls =
	"h-10 min-w-0 rounded-lg border border-input bg-transparent px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

// Dialog edit model lengkap ala SumoRouter: nama, deskripsi, harga jual
// input/output/cache, aktif, reasoning/vision/mode, context, harga
// off-peak + jadwal, label diskon.
export function ModelEditButton({
	model,
	enabled,
}: {
	model: Model;
	enabled: boolean;
}) {
	const invalidate = useKukerKeyInvalidate();
	const [open, setOpen] = useState(false);
	const [err, setErr] = useState("");
	const update = api.kukerkey.modelUpdate.useMutation({
		onSuccess: () => {
			invalidate();
			setOpen(false);
		},
		onError: (e) => setErr(e.message),
	});
	if (!enabled) return null;
	const numOrNull = (v: FormDataEntryValue | null) => {
		const s = String(v ?? "").trim();
		return s === "" ? null : Number(s);
	};
	const priceRow = (
		label: string,
		name: string,
		value: number | null,
		cost: number | null,
		required = false,
	) => (
		<Field label={label}>
			<Input
				name={name}
				type="number"
				min={0}
				step="any"
				required={required}
				defaultValue={value ?? ""}
			/>
			{cost != null ? (
				<p className="text-xs text-muted-foreground">
					Modal {fmtIdrPrecise(cost)}
				</p>
			) : null}
		</Field>
	);
	return (
		<Dialog
			open={open}
			onOpenChange={(next) => {
				if (next) setErr("");
				setOpen(next);
			}}
		>
			<DialogTrigger asChild>
				<Button
					size="icon"
					variant="ghost"
					aria-label={`Edit model ${model.slug}`}
				>
					<Pencil />
				</Button>
			</DialogTrigger>
			<DialogContent
				className="max-h-[90dvh] overflow-y-auto sm:max-w-lg"
				onOpenAutoFocus={(e) => e.preventDefault()}
			>
				<DialogHeader>
					<DialogTitle className="break-all">{model.slug}</DialogTitle>
					<DialogDescription>
						Harga jual, ketersediaan, dan label model ini.
					</DialogDescription>
				</DialogHeader>
				<form
					key={String(open)}
					className="flex flex-col gap-3"
					onSubmit={(e) => {
						e.preventDefault();
						const form = new FormData(e.currentTarget);
						const prompt = Number(form.get("prompt"));
						const completion = Number(form.get("completion"));
						const cache = numOrNull(form.get("cache"));
						const offPrompt = numOrNull(form.get("offPrompt"));
						const offCompletion = numOrNull(form.get("offCompletion"));
						const offCache = numOrNull(form.get("offCache"));
						const context = numOrNull(form.get("context"));
						const prices = [
							prompt,
							completion,
							cache,
							offPrompt,
							offCompletion,
							offCache,
						];
						if (
							prices.some((v) => v != null && (!Number.isFinite(v) || v < 0)) ||
							(context != null && (!Number.isFinite(context) || context < 0))
						) {
							setErr("Harga dan panjang konteks harus angka 0 atau lebih.");
							return;
						}
						let schedule: Record<string, unknown> | null = null;
						const scheduleText = String(form.get("schedule") ?? "").trim();
						if (scheduleText) {
							try {
								schedule = JSON.parse(scheduleText);
							} catch {
								setErr("Jadwal di luar jam sibuk harus JSON yang valid.");
								return;
							}
						}
						setErr("");
						update.mutate({
							slug: model.slug,
							name: String(form.get("name") ?? "").trim(),
							description: String(form.get("description") ?? "").trim(),
							promptPriceIdrPerMillion: prompt,
							completionPriceIdrPerMillion: completion,
							cachePriceIdrPerMillion: cache,
							active: form.get("active") === "on",
							reasoning: String(form.get("reasoning")) as "auto" | "on" | "off",
							vision: String(form.get("vision")) as "auto" | "on" | "off",
							mode: String(form.get("mode")) as
								| "auto"
								| "chat"
								| "embedding"
								| "decision",
							contextLength: context == null ? null : Math.floor(context),
							offpeakPromptPriceIdrPerMillion: offPrompt,
							offpeakCompletionPriceIdrPerMillion: offCompletion,
							offpeakCachePriceIdrPerMillion: offCache,
							offpeakSchedule: schedule,
							discountLabel: String(form.get("discountLabel") ?? "").trim(),
							discountOn: (["input", "output", "cache"] as const).filter(
								(v) => form.get(`discount-${v}`) === "on",
							),
						});
					}}
				>
					<Field label="Nama tampil">
						<Input name="name" defaultValue={model.name} required />
					</Field>
					<Field label="Deskripsi">
						<Textarea
							name="description"
							defaultValue={model.description}
							rows={2}
						/>
					</Field>
					{priceRow(
						"Harga jual masuk / 1 juta token (Rp)",
						"prompt",
						model.inputPriceIdr,
						model.costInputIdr,
						true,
					)}
					{priceRow(
						"Harga jual keluar / 1 juta token (Rp)",
						"completion",
						model.outputPriceIdr,
						model.costOutputIdr,
						true,
					)}
					{priceRow(
						"Harga jual cache / 1 juta token (Rp, kosong = ikut masuk)",
						"cache",
						model.sellCacheIdr,
						model.costCacheIdr,
					)}
					<div className="flex items-center gap-2 text-sm">
						<Checkbox
							id={`active-${model.slug}`}
							name="active"
							defaultChecked={model.active}
						/>
						<Label htmlFor={`active-${model.slug}`}>Aktif</Label>
					</div>
					<div className="grid gap-3 sm:grid-cols-3">
						<Field label="Reasoning">
							<select
								name="reasoning"
								className={selectCls}
								defaultValue={model.override.reasoning || "auto"}
							>
								<option value="auto">
									Otomatis ({model.supportsReasoning ? "ya" : "tidak"})
								</option>
								<option value="on">Ya</option>
								<option value="off">Tidak</option>
							</select>
						</Field>
						<Field label="Vision">
							<select
								name="vision"
								className={selectCls}
								defaultValue={model.override.vision || "auto"}
							>
								<option value="auto">
									Otomatis ({model.supportsVision ? "ya" : "tidak"})
								</option>
								<option value="on">Ya</option>
								<option value="off">Tidak</option>
							</select>
						</Field>
						<Field label="Mode">
							<select
								name="mode"
								className={selectCls}
								defaultValue={model.override.mode || "auto"}
							>
								<option value="auto">Otomatis ({model.mode})</option>
								<option value="chat">Chat</option>
								<option value="embedding">Embedding</option>
								<option value="decision">Decision</option>
							</select>
						</Field>
					</div>
					<Field label="Panjang konteks (token, kosong = bawaan)">
						<Input
							name="context"
							type="number"
							min={0}
							step={1}
							defaultValue={model.contextLength ?? ""}
						/>
					</Field>
					<p className="text-sm font-medium">
						Harga di luar jam sibuk / 1 juta token (Rp)
					</p>
					{priceRow(
						"Di luar jam sibuk, masuk",
						"offPrompt",
						model.offpeakInputIdr,
						null,
					)}
					{priceRow(
						"Di luar jam sibuk, keluar",
						"offCompletion",
						model.offpeakOutputIdr,
						null,
					)}
					{priceRow(
						"Di luar jam sibuk, cache",
						"offCache",
						model.offpeakCacheIdr,
						null,
					)}
					<Field label="Jadwal di luar jam sibuk (JSON, kosong = bawaan)">
						<Textarea
							name="schedule"
							rows={2}
							defaultValue={
								model.offpeakSchedule
									? JSON.stringify(model.offpeakSchedule, null, 2)
									: ""
							}
							placeholder='{"windows":[{"weekdays":[1,2,3,4,5],"hours_utc":["16:30-00:30"]}]}'
						/>
					</Field>
					<Field label="Label diskon (mis. -50%)">
						<Input
							name="discountLabel"
							maxLength={24}
							defaultValue={model.discountLabel}
						/>
					</Field>
					<div className="flex flex-wrap gap-4 text-sm">
						{(["input", "output", "cache"] as const).map((v) => (
							<div key={v} className="flex items-center gap-2">
								<Checkbox
									id={`discount-${model.slug}-${v}`}
									name={`discount-${v}`}
									defaultChecked={model.discountOn.includes(v)}
								/>
								<Label htmlFor={`discount-${model.slug}-${v}`}>
									{v === "input"
										? "Masuk"
										: v === "output"
											? "Keluar"
											: "Cache"}
								</Label>
							</div>
						))}
					</div>
					{err ? <p className="text-sm text-destructive">{err}</p> : null}
					<DialogFooter className="sticky bottom-0 -mx-6 -mb-6 border-t bg-background px-6 py-4">
						<Button
							type="button"
							variant="outline"
							onClick={() => setOpen(false)}
						>
							Batal
						</Button>
						<Button type="submit" disabled={update.isPending}>
							Simpan
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}

// ---------- Paket ----------

export function PackageForm({ pkg, enabled }: { pkg?: Pkg; enabled: boolean }) {
	const invalidate = useKukerKeyInvalidate();
	const [open, setOpen] = useState(false);
	const [active, setActive] = useState(pkg?.active ?? true);
	const [pending, setPending] = useState<{
		id: string;
		name: string;
		tokens: number;
		priceIdr: number;
		validDays: number;
		models: string[];
	} | null>(null);
	const [msg, setMsg] = useState("");
	const upsert = api.kukerkey.packageUpsert.useMutation({
		onSuccess: () => {
			invalidate();
			setPending(null);
			setOpen(false);
		},
		onError: (e) => setMsg(e.message),
	});
	if (!enabled) return null;
	return (
		<>
			<Dialog open={open} onOpenChange={setOpen}>
				<DialogTrigger asChild>
					<Button size="sm" variant={pkg ? "outline" : "default"}>
						{pkg ? "Ubah paket" : "Paket baru"}
					</Button>
				</DialogTrigger>
				<DialogContent onOpenAutoFocus={(e) => e.preventDefault()}>
					<DialogHeader>
						<DialogTitle>
							{pkg ? `Ubah ${pkg.name}` : "Paket token baru"}
						</DialogTitle>
						<DialogDescription>
							Harga baru tidak mengubah paket yang sudah dibeli.
						</DialogDescription>
					</DialogHeader>
					<form
						className="flex flex-col gap-3"
						onSubmit={(e) => {
							e.preventDefault();
							const form = new FormData(e.currentTarget);
							setPending({
								id: pkg?.id ?? String(form.get("id") ?? "").trim(),
								name: String(form.get("name") ?? "").trim(),
								tokens: Number(form.get("tokens")),
								priceIdr: Number(form.get("price")),
								validDays: Number(form.get("validDays")),
								models: String(form.get("models") ?? "")
									.split(",")
									.map((item) => item.trim())
									.filter(Boolean),
							});
						}}
					>
						<div className="grid gap-3 sm:grid-cols-2">
							<Field label="ID paket">
								<Input
									name="id"
									required
									disabled={Boolean(pkg)}
									defaultValue={pkg?.id ?? ""}
									placeholder="paket-baru"
								/>
							</Field>
							<Field label="Nama">
								<Input name="name" required defaultValue={pkg?.name ?? ""} />
							</Field>
							<Field label="Token">
								<Input
									name="tokens"
									type="number"
									required
									min={0}
									defaultValue={pkg?.tokens ?? ""}
								/>
							</Field>
							<Field label="Harga (Rp)">
								<Input
									name="price"
									type="number"
									required
									min={0}
									defaultValue={pkg?.priceIdr ?? ""}
								/>
							</Field>
							<Field label="Masa berlaku (hari)">
								<Input
									name="validDays"
									type="number"
									required
									min={1}
									defaultValue={pkg?.validDays ?? 30}
								/>
							</Field>
							<Field label="Model (pisah koma)">
								<Input
									name="models"
									defaultValue={pkg?.models.join(", ") ?? ""}
									placeholder="glm-5.3-flash"
								/>
							</Field>
							<div className="flex items-center gap-2">
								<Switch
									checked={active}
									onCheckedChange={setActive}
									aria-label="Paket aktif dijual"
								/>
								<Label>Aktif dijual</Label>
							</div>
						</div>
						{msg ? <p className="text-sm text-destructive">{msg}</p> : null}
						<DialogFooter className="sticky bottom-0 -mx-6 -mb-6 border-t bg-background px-6 py-4">
							<Button
								type="button"
								variant="outline"
								onClick={() => setOpen(false)}
							>
								Batal
							</Button>
							<Button type="submit" disabled={upsert.isPending}>
								Simpan paket
							</Button>
						</DialogFooter>
					</form>
				</DialogContent>
			</Dialog>
			<PendingConfirm
				open={pending !== null}
				title="Konfirmasi paket"
				description={
					pending
						? `Simpan paket ${pending.name || pending.id}: ${fmtNum(pending.tokens)} token, ${fmtIdr(pending.priceIdr)}, ${pending.validDays} hari, ${active ? "aktif" : "nonaktif"}.`
						: ""
				}
				confirmLabel="Ya, simpan"
				onCancel={() => setPending(null)}
				pending={upsert.isPending}
				onConfirm={async () => {
					if (pending) await upsert.mutateAsync({ ...pending, active });
				}}
			/>
		</>
	);
}

// ---------- Provider ----------

const providerStatusLabel = (status: string) =>
	status === "proven_upstream"
		? "Upstream terbukti"
		: status === "key_configured_unproven"
			? "Kunci terisi, belum terbukti"
			: status === "waiting_provider_key"
				? "Menunggu kunci provider"
				: status;

export function ProviderActions({
	provider,
	enabled,
}: {
	provider: Provider;
	enabled: boolean;
}) {
	const invalidate = useKukerKeyInvalidate();
	const [msg, setMsg] = useState("");
	const settings = api.kukerkey.providerSettings.useMutation({
		onSuccess: invalidate,
		onError: (e) => setMsg(e.message),
	});
	const provision = api.kukerkey.providerProvision.useMutation({
		onSuccess: () => {
			invalidate();
			setMsg("Channel aktif.");
		},
		onError: (e) => setMsg(e.message),
	});
	if (!enabled) return null;
	return (
		<div className="flex flex-col gap-1.5">
			<div className="flex flex-wrap items-center gap-1.5">
				<form
					className="flex items-center gap-1.5"
					onSubmit={(e) => {
						e.preventDefault();
						const priority = Number(
							new FormData(e.currentTarget).get("priority"),
						);
						if (priority > 0)
							settings.mutate({ slug: provider.slug, priority });
					}}
				>
					<Input
						name="priority"
						type="number"
						required
						min={1}
						max={999}
						className="h-11 w-24 sm:h-10"
						aria-label={`Prioritas ${provider.name}`}
						defaultValue={provider.priority || ""}
					/>
					<Button
						size="sm"
						variant="outline"
						type="submit"
						disabled={settings.isPending}
					>
						Prioritas
					</Button>
				</form>
				<ConfirmButton
					label="Buat channel"
					title={`Buat channel ${provider.name}?`}
					description={
						provider.keyConfigured
							? `Kunci ${provider.keyHint} terisi. Channel dibuat dan diaktifkan.`
							: `Kunci ${provider.keyHint} belum diisi. Channel belum bisa dibuat.`
					}
					confirmLabel="Ya, buat channel"
					disabled={provision.isPending || !provider.keyConfigured}
					onConfirm={async () => {
						await provision.mutateAsync({ slug: provider.slug });
					}}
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
				`Status: ${order.order?.status ?? "-"}, saldo ${order.credited ? "sudah terkredit" : "belum terkredit"}.`,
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
	const [msg, setMsg] = useState("");
	const reply = api.kukerkey.ticketReply.useMutation({
		onSuccess: () => {
			invalidate();
			setOpen(false);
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
				<DialogContent onOpenAutoFocus={(e) => e.preventDefault()}>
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
					<form
						className="flex flex-col gap-3"
						onSubmit={(e) => {
							e.preventDefault();
							const body = String(
								new FormData(e.currentTarget).get("body") ?? "",
							).trim();
							if (body) reply.mutate({ id: ticket.id, body });
						}}
					>
						<Field label="Balasan admin">
							<Textarea name="body" required rows={4} />
						</Field>
						{msg ? <p className="text-sm text-destructive">{msg}</p> : null}
						<DialogFooter className="sticky bottom-0 -mx-6 -mb-6 border-t bg-background px-6 py-4">
							<Button
								type="button"
								variant="outline"
								onClick={() => setOpen(false)}
							>
								Batal
							</Button>
							<Button type="submit" disabled={reply.isPending}>
								Kirim balasan
							</Button>
						</DialogFooter>
					</form>
				</DialogContent>
			</Dialog>
			{ticket.status !== "closed" ? (
				<ConfirmButton
					label="Tutup"
					title="Tutup tiket ini?"
					description="Tiket ditandai selesai. Pelanggan masih bisa membalas bila perlu."
					confirmLabel="Ya, tutup tiket"
					destructive
					disabled={status.isPending}
					onConfirm={async () => {
						await status.mutateAsync({ id: ticket.id, status: "closed" });
					}}
				/>
			) : (
				<ConfirmButton
					label="Buka lagi"
					title="Buka lagi tiket ini?"
					description="Tiket kembali berstatus terbuka."
					confirmLabel="Ya, buka lagi"
					disabled={status.isPending}
					onConfirm={async () => {
						await status.mutateAsync({ id: ticket.id, status: "open" });
					}}
				/>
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
	const [pendingCoupon, setPendingCoupon] = useState<{
		code: string;
		valueIdr: number;
		maxRedemptions: number;
	} | null>(null);
	const [annOpen, setAnnOpen] = useState(false);
	const [msg, setMsg] = useState("");
	const couponCreate = api.kukerkey.couponCreate.useMutation({
		onSuccess: () => {
			invalidate();
			setPendingCoupon(null);
			setCouponOpen(false);
		},
		onError: (e) => setMsg(e.message),
	});
	const announcementCreate = api.kukerkey.announcementCreate.useMutation({
		onSuccess: () => {
			invalidate();
			setAnnOpen(false);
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
					<DialogContent onOpenAutoFocus={(e) => e.preventDefault()}>
						<DialogHeader>
							<DialogTitle>Kupon saldo baru</DialogTitle>
							<DialogDescription>Sekali per akun.</DialogDescription>
						</DialogHeader>
						<form
							className="flex flex-col gap-3"
							onSubmit={(e) => {
								e.preventDefault();
								const form = new FormData(e.currentTarget);
								setPendingCoupon({
									code: String(form.get("code") ?? "")
										.trim()
										.toUpperCase(),
									valueIdr: Number(form.get("value")),
									maxRedemptions: Number(form.get("maxRedemptions")) || 0,
								});
							}}
						>
							<div className="grid gap-3 sm:grid-cols-3">
								<Field label="Kode">
									<Input name="code" required placeholder="HEMAT5000" />
								</Field>
								<Field label="Nilai saldo (Rp)">
									<Input name="value" type="number" required min={1} />
								</Field>
								<Field label="Maks penebusan (0 = tanpa batas)">
									<Input
										name="maxRedemptions"
										type="number"
										min={0}
										defaultValue={0}
									/>
								</Field>
							</div>
							{msg ? <p className="text-sm text-destructive">{msg}</p> : null}
							<DialogFooter className="sticky bottom-0 -mx-6 -mb-6 border-t bg-background px-6 py-4">
								<Button
									type="button"
									variant="outline"
									onClick={() => setCouponOpen(false)}
								>
									Batal
								</Button>
								<Button type="submit" disabled={couponCreate.isPending}>
									Buat kupon
								</Button>
							</DialogFooter>
						</form>
					</DialogContent>
				</Dialog>
			)}
			<PendingConfirm
				open={pendingCoupon !== null}
				title="Konfirmasi kupon"
				description={
					pendingCoupon
						? `Kupon ${pendingCoupon.code} senilai ${fmtIdr(pendingCoupon.valueIdr)}${pendingCoupon.maxRedemptions ? `, maks ${pendingCoupon.maxRedemptions} penebusan` : ""}.`
						: ""
				}
				confirmLabel="Ya, buat"
				onCancel={() => setPendingCoupon(null)}
				pending={couponCreate.isPending}
				onConfirm={async () => {
					if (pendingCoupon) await couponCreate.mutateAsync(pendingCoupon);
				}}
			/>
			{(!show || show === "pengumuman") && (
				<Dialog open={annOpen} onOpenChange={setAnnOpen}>
					<DialogTrigger asChild>
						<Button size="sm" variant="outline">
							Pengumuman baru
						</Button>
					</DialogTrigger>
					<DialogContent onOpenAutoFocus={(e) => e.preventDefault()}>
						<DialogHeader>
							<DialogTitle>Pengumuman baru</DialogTitle>
							<DialogDescription>Tampil ke pelanggan.</DialogDescription>
						</DialogHeader>
						<form
							className="flex flex-col gap-3"
							onSubmit={(e) => {
								e.preventDefault();
								const form = new FormData(e.currentTarget);
								announcementCreate.mutate({
									title: String(form.get("title") ?? "").trim(),
									body: String(form.get("body") ?? "").trim(),
								});
							}}
						>
							<Field label="Judul">
								<Input name="title" required />
							</Field>
							<Field label="Isi">
								<Textarea name="body" required rows={4} />
							</Field>
							{msg ? <p className="text-sm text-destructive">{msg}</p> : null}
							<DialogFooter className="sticky bottom-0 -mx-6 -mb-6 border-t bg-background px-6 py-4">
								<Button
									type="button"
									variant="outline"
									onClick={() => setAnnOpen(false)}
								>
									Batal
								</Button>
								<Button type="submit" disabled={announcementCreate.isPending}>
									Terbitkan
								</Button>
							</DialogFooter>
						</form>
					</DialogContent>
				</Dialog>
			)}
		</div>
	);
}

// Toggle boolean dengan optimistic update pada query section marketing;
// gagal = kembali ke nilai sebelumnya.
function useMarketingToggle<TInput extends { active: boolean }>(
	mutation: {
		mutate: (input: TInput) => void;
		isPending: boolean;
	},
	apply: (data: Dashboard, input: TInput) => Dashboard,
) {
	const utils = api.useUtils();
	return {
		isPending: mutation.isPending,
		mutate: async (input: TInput) => {
			await utils.kukerkey.dashboard.cancel({ part: "marketing" });
			const previous = utils.kukerkey.dashboard.getData({
				part: "marketing",
			});
			utils.kukerkey.dashboard.setData({ part: "marketing" }, (old) =>
				old ? apply(old, input) : old,
			);
			mutation.mutate(input);
			return previous;
		},
	};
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
	const utils = api.useUtils();
	const invalidate = useKukerKeyInvalidate();
	const toggle = api.kukerkey.couponStatus.useMutation({
		onSuccess: () => {
			invalidate();
			toast.success("Status kupon diperbarui.");
		},
		onError: (e) => {
			utils.kukerkey.dashboard.invalidate({ part: "marketing" });
			toast.error(e.message);
		},
	});
	const optimistic = useMarketingToggle(toggle, (data, input) => ({
		...data,
		marketing: data.marketing
			? {
					...data.marketing,
					coupons: data.marketing.coupons.map((coupon) =>
						coupon.code === code ? { ...coupon, active: input.active } : coupon,
					),
				}
			: data.marketing,
	}));
	if (!enabled) return null;
	return (
		<ConfirmButton
			label={active ? "Nonaktifkan" : "Aktifkan"}
			title={`${active ? "Nonaktifkan" : "Aktifkan"} kupon ${code}?`}
			description={
				active
					? "Kupon tidak bisa ditebus lagi. Saldo yang sudah ditebus tidak berubah."
					: "Kupon bisa ditebus pelanggan lagi."
			}
			confirmLabel={active ? "Ya, nonaktifkan" : "Ya, aktifkan"}
			destructive={active}
			disabled={toggle.isPending}
			onConfirm={async () => {
				await optimistic.mutate({ code, active: !active });
			}}
		/>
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
	const utils = api.useUtils();
	const invalidate = useKukerKeyInvalidate();
	const toggle = api.kukerkey.announcementStatus.useMutation({
		onSuccess: () => {
			invalidate();
			toast.success("Status pengumuman diperbarui.");
		},
		onError: (e) => {
			utils.kukerkey.dashboard.invalidate({ part: "marketing" });
			toast.error(e.message);
		},
	});
	const optimistic = useMarketingToggle(toggle, (data, input) => ({
		...data,
		marketing: data.marketing
			? {
					...data.marketing,
					announcements: data.marketing.announcements.map((ann) =>
						ann.id === id ? { ...ann, active: input.active } : ann,
					),
				}
			: data.marketing,
	}));
	if (!enabled || !id) return null;
	return (
		<ConfirmButton
			label={active ? "Sembunyikan" : "Tampilkan"}
			title={`${active ? "Sembunyikan" : "Tampilkan"} pengumuman ini?`}
			description={
				active
					? "Pengumuman tidak lagi tampil ke pelanggan."
					: "Pengumuman tampil ke pelanggan."
			}
			confirmLabel={active ? "Ya, sembunyikan" : "Ya, tampilkan"}
			destructive={active}
			disabled={toggle.isPending}
			onConfirm={async () => {
				await optimistic.mutate({ id, active: !active });
			}}
		/>
	);
}

// ---------- Playground ----------

export function PlaygroundSection({ data }: { data: Dashboard }) {
	const models = (data.models ?? []).filter((model) => model.active);
	const defaultModel =
		models.find((m) => m.slug === "glm-5.3-flash")?.slug ??
		models[0]?.slug ??
		"";
	const [result, setResult] = useState<{
		content: string;
		promptTokens: number;
		completionTokens: number;
		costIdr: number;
		sellIdr: number;
		latencyMs: number;
	} | null>(null);
	const [msg, setMsg] = useState("");
	const [modelQuery, setModelQuery] = useState("");
	const [selectedModel, setSelectedModel] = useState(defaultModel);
	const [copied, setCopied] = useState(false);
	const [streaming, setStreaming] = useState(false);
	const abortRef = useRef<AbortController | null>(null);
	const invalidate = useKukerKeyInvalidate();
	const visibleModels = models.filter((item) =>
		item.slug.toLowerCase().includes(modelQuery.trim().toLowerCase()),
	);
	const runStream = async (payload: {
		model: string;
		messages: Array<{ role: "system" | "user"; content: string }>;
		temperature: number;
		maxTokens: number;
	}) => {
		setMsg("");
		setResult(null);
		setStreaming(true);
		const controller = new AbortController();
		abortRef.current = controller;
		let content = "";
		try {
			const response = await fetch("/api/kukerkey/playground/stream", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({
					model: payload.model,
					messages: payload.messages,
					temperature: payload.temperature,
					max_tokens: payload.maxTokens,
				}),
				signal: controller.signal,
			});
			if (!response.ok || !response.body) {
				const data = (await response.json().catch(() => ({}))) as {
					error?: { message?: string };
				};
				throw new Error(
					data.error?.message || `Playground menjawab HTTP ${response.status}`,
				);
			}
			const reader = response.body.getReader();
			const decoder = new TextDecoder();
			let buffer = "";
			for (;;) {
				const { done, value } = await reader.read();
				if (done) break;
				buffer += decoder.decode(value, { stream: true });
				const lines = buffer.split("\n");
				buffer = lines.pop() ?? "";
				for (const line of lines) {
					const trimmed = line.trim();
					if (!trimmed.startsWith("data:")) continue;
					const raw = trimmed.slice(5).trim();
					if (!raw || raw === "[DONE]") continue;
					let event: {
						type?: string;
						content?: string;
						message?: string;
						usage?: {
							prompt_tokens?: number;
							completion_tokens?: number;
						};
						cost_idr?: number;
						sell_idr?: number;
						latency_ms?: number;
					};
					try {
						event = JSON.parse(raw);
					} catch {
						continue;
					}
					if (event.type === "delta" && event.content) {
						content += event.content;
						setResult({
							content,
							promptTokens: 0,
							completionTokens: 0,
							costIdr: 0,
							sellIdr: 0,
							latencyMs: 0,
						});
					} else if (event.type === "done") {
						setResult({
							content: event.content ?? content,
							promptTokens: event.usage?.prompt_tokens ?? 0,
							completionTokens: event.usage?.completion_tokens ?? 0,
							costIdr: event.cost_idr ?? 0,
							sellIdr: event.sell_idr ?? 0,
							latencyMs: event.latency_ms ?? 0,
						});
					} else if (event.type === "error") {
						setMsg(event.message ?? "Streaming terputus");
					}
				}
			}
			invalidate();
		} catch (error) {
			if ((error as Error)?.name === "AbortError") {
				setMsg("Pengiriman dibatalkan.");
			} else {
				setMsg(error instanceof Error ? error.message : "Playground gagal");
			}
		} finally {
			setStreaming(false);
			abortRef.current = null;
		}
	};
	if (!isAdapter(data)) {
		return (
			<Card>
				<CardHeader>
					<CardTitle>Playground</CardTitle>
					<CardDescription>
						Belum tersambung. Sambungkan di Pengaturan.
					</CardDescription>
				</CardHeader>
			</Card>
		);
	}
	return (
		<div className="flex flex-col gap-4">
			<Card>
				<CardHeader>
					<CardTitle>Playground</CardTitle>
					<CardDescription>
						Biaya owner, saldo pelanggan tidak bergerak.
						{data.settings && !data.settings.playgroundConfigured
							? " Kunci playground belum diisi di server, jadi pengiriman akan gagal."
							: ""}
					</CardDescription>
				</CardHeader>
				<CardContent>
					<form
						className="flex flex-col gap-3"
						onSubmit={(e) => {
							e.preventDefault();
							const form = new FormData(e.currentTarget);
							const system = String(form.get("system") ?? "");
							void runStream({
								model: selectedModel,
								messages: [
									...(system.trim()
										? [{ role: "system" as const, content: system }]
										: []),
									{
										role: "user" as const,
										content: String(form.get("prompt") ?? ""),
									},
								],
								temperature: Number(form.get("temperature")),
								maxTokens: Number(form.get("maxTokens")),
							});
						}}
					>
						<div className="grid gap-3 sm:grid-cols-3">
							<Field label="Model">
								<select
									name="model"
									required
									className="h-10 min-w-0 rounded-lg border border-input bg-transparent px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
									defaultValue={defaultModel}
								>
									{models
										.filter((item) =>
											item.slug
												.toLowerCase()
												.includes(modelQuery.trim().toLowerCase()),
										)
										.map((item) => (
											<option key={item.slug} value={item.slug}>
												{item.slug}
												{item.isFree ? " (gratis)" : ""}
											</option>
										))}
								</select>
							</Field>
							<Field label="Suhu (temperature)">
								<Input
									name="temperature"
									type="number"
									required
									step="0.1"
									min={0}
									max={2}
									defaultValue="0.7"
								/>
							</Field>
							<Field label="Maks token keluar">
								<Input
									name="maxTokens"
									type="number"
									required
									min={1}
									defaultValue="512"
								/>
							</Field>
						</div>
						<Field label="Instruksi sistem (opsional)">
							<Textarea name="system" rows={2} />
						</Field>
						<Field label="Pesan">
							<Textarea
								name="prompt"
								required
								rows={4}
								placeholder="Tulis pesan uji"
							/>
						</Field>
						<div className="flex flex-wrap gap-2">
							<Button
								type="submit"
								disabled={
									streaming || !selectedModel || visibleModels.length === 0
								}
							>
								{streaming ? "Mengirim..." : "Kirim"}
							</Button>
							{streaming ? (
								<Button
									type="button"
									variant="outline"
									onClick={() => abortRef.current?.abort()}
								>
									Batalkan
								</Button>
							) : null}
						</div>
						{streaming ? (
							<p className="text-xs text-muted-foreground" role="status">
								Jawaban tampil bertahap (streaming)...
							</p>
						) : null}
						{msg ? <p className="text-sm text-destructive">{msg}</p> : null}
						{result ? (
							<div className="flex flex-col gap-2">
								<Separator />
								<div className="flex items-start justify-between gap-2">
									<p className="min-w-0 whitespace-pre-wrap text-sm">
										{result.content}
									</p>
									<Button
										type="button"
										size="sm"
										variant="outline"
										className="min-h-11 shrink-0 sm:min-h-9"
										onClick={async () => {
											await navigator.clipboard.writeText(result.content);
											setCopied(true);
											window.setTimeout(() => setCopied(false), 1600);
										}}
									>
										{copied ? "Tersalin" : "Salin hasil"}
									</Button>
								</div>
								<p className="text-xs text-muted-foreground">
									Token masuk {fmtNum(result.promptTokens)}, keluar{" "}
									{fmtNum(result.completionTokens)} · modal{" "}
									{fmtIdrPrecise(result.costIdr)} · harga jual setara{" "}
									{fmtIdrPrecise(result.sellIdr)} · {fmtNum(result.latencyMs)}{" "}
									ms
								</p>
							</div>
						) : null}
					</form>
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
	const [pending, setPending] = useState<{
		dailyTokens: number;
		trialDays: number;
	} | null>(null);
	const [msg, setMsg] = useState("");
	const [query, setQuery] = useState("");
	const [page, setPage] = useState(1);
	const update = api.kukerkey.freeQuotaUpdate.useMutation({
		onSuccess: () => {
			invalidate();
			setPending(null);
			setMsg("Tersimpan.");
		},
		onError: (e) => setMsg(e.message),
	});
	if (!freeQuota) {
		return (
			<Card>
				<CardHeader>
					<CardTitle>Token gratis</CardTitle>
					<CardDescription>
						Belum tersambung. Sambungkan di Pengaturan.
					</CardDescription>
				</CardHeader>
			</Card>
		);
	}
	const eligible = freeQuota.users.filter((user) => user.eligible);
	const filteredUsers = freeQuota.users.filter((user) =>
		`${user.name} ${user.email}`
			.toLowerCase()
			.includes(query.trim().toLowerCase()),
	);
	const userPage = paginate(filteredUsers, page, 20);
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
				<CardHeader>
					<CardTitle>Aturan</CardTitle>
					<CardDescription>
						Urutan: model Rp0 → kuota gratis → paket → saldo.
					</CardDescription>
				</CardHeader>
				<CardContent>
					<form
						className="flex flex-col gap-3"
						onSubmit={(e) => {
							e.preventDefault();
							const form = new FormData(e.currentTarget);
							setPending({
								dailyTokens: Number(form.get("dailyTokens")),
								trialDays: Number(form.get("trialDays")),
							});
						}}
					>
						<div className="grid gap-3 sm:grid-cols-3">
							<div className="flex items-center gap-2">
								<Switch
									checked={enabled}
									onCheckedChange={setEnabled}
									aria-label="Kuota gratis aktif"
								/>
								<Label>Kuota gratis aktif</Label>
							</div>
							<Field label="Token per hari">
								<Input
									name="dailyTokens"
									type="number"
									required
									min={0}
									defaultValue={freeQuota.config.dailyTokens}
								/>
							</Field>
							<Field label="Hari trial sejak daftar">
								<Input
									name="trialDays"
									type="number"
									required
									min={0}
									defaultValue={freeQuota.config.trialDays}
								/>
							</Field>
						</div>
						<div>
							<Button type="submit" disabled={update.isPending}>
								Simpan aturan
							</Button>
						</div>
						{msg ? (
							<p className="text-sm text-muted-foreground">{msg}</p>
						) : null}
					</form>
					<PendingConfirm
						open={pending !== null}
						title="Konfirmasi kuota gratis"
						description={
							pending
								? `Kuota ${enabled ? "aktif" : "mati"}, ${fmtNum(pending.dailyTokens)} token per hari selama ${pending.trialDays} hari sejak daftar.`
								: ""
						}
						confirmLabel="Ya, simpan"
						onCancel={() => setPending(null)}
						pending={update.isPending}
						onConfirm={async () => {
							if (pending) await update.mutateAsync({ enabled, ...pending });
						}}
					/>
				</CardContent>
			</Card>
			<Card>
				<CardHeader>
					<CardTitle>Pengguna ({fmtNum(filteredUsers.length)})</CardTitle>
					<CardDescription>
						Model yang memakai kuota:{" "}
						{freeQuota.config.modelSlugs.length > 0
							? freeQuota.config.modelSlugs.join(", ")
							: "belum ada model tercatat"}
						.
					</CardDescription>
					<div className="mt-2">
						<KukerSearch
							value={query}
							onChange={(v) => {
								setQuery(v);
								setPage(1);
							}}
							placeholder="Cari nama atau email pengguna"
							label="Cari pengguna kuota gratis"
						/>
					</div>
				</CardHeader>
				<CardContent className="p-0">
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
							{userPage.rows.map((user) => (
								<TableRow key={user.id}>
									<TableCell
										className="max-w-52 truncate font-medium"
										title={user.email}
									>
										{user.name || user.email}
										<span className="block truncate text-xs font-normal text-muted-foreground">
											{user.email} · daftar {fmtDateOnly(user.createdAt)}
										</span>
									</TableCell>
									<TableCell>
										<Badge
											variant={user.eligible ? "green" : "blank"}
											className="h-auto min-h-5 px-2 py-0.5"
										>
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
												className="block h-full rounded-full"
												style={{
													width: `${freeQuota.config.dailyTokens > 0 ? Math.min(100, (user.remainingToday / freeQuota.config.dailyTokens) * 100) : 0}%`,
													backgroundColor: "hsl(var(--chart-1))",
												}}
											/>
										</span>
									</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				</CardContent>
			</Card>
		</div>
	);
}

// ---------- Monitor ----------

const healthLabel = (health: string) =>
	health === "online"
		? "Sehat"
		: health === "degraded"
			? "Terganggu"
			: health === "down"
				? "Gagal"
				: "Belum ada trafik";

export function MonitorSection({ data }: { data: Dashboard }) {
	const monitor = data.monitor;
	if (!monitor) {
		return (
			<Card>
				<CardHeader>
					<CardTitle>Monitor</CardTitle>
					<CardDescription>
						Belum tersambung. Sambungkan di Pengaturan.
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
					label="Gateway"
					value={monitor.gatewayStatus === "ok" ? "Sehat" : "Tidak terjangkau"}
				/>
				<StatCard
					icon={Network}
					label="Channel"
					value={fmtNum(monitor.channels.length)}
				/>
				<StatCard
					icon={Activity}
					label="Model sehat"
					value={fmtNum(active.filter((m) => m.health === "online").length)}
					hint="berdasarkan log request 7 hari"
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
					message={`Channel belum terbaca: ${monitor.channelsError}`}
				/>
			) : null}
			<Card>
				<CardHeader>
					<CardTitle>Channel</CardTitle>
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
								Belum ada channel.
							</p>
						)}
					</div>
				</CardContent>
			</Card>
			<Card>
				<CardHeader>
					<CardTitle>Kesehatan model</CardTitle>
					<CardDescription>
						Dihitung dari log request 7 hari terakhir. Bar 24 jam: hijau semua
						berhasil, kuning sebagian error, merah semua error, abu-abu tidak
						ada request.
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
											<Badge
												className="h-auto min-h-5 shrink-0 px-2 py-0.5"
												variant="blue"
											>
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
											? ` · request terakhir lewat ${model.lastSource || model.providers[0] || "-"}, ${fmtAgo(model.lastAt)}`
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
												className={`h-5 w-1.5 rounded-sm ${b.requests === 0 ? "bg-muted-foreground/30" : b.errors === 0 ? "bg-[hsl(var(--chart-1))]" : b.errors >= b.requests ? "bg-[hsl(var(--chart-2))]" : "bg-[hsl(var(--chart-4))]"}`}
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
	const [pending, setPending] = useState<{
		markup: number;
		action: "save" | "sync";
	} | null>(null);
	const [msg, setMsg] = useState("");
	const update = api.kukerkey.settingsUpdate.useMutation({
		onSuccess: () => {
			invalidate();
			setPending(null);
			setMsg("Tersimpan.");
		},
		onError: (e) => setMsg(e.message),
	});
	const sync = api.kukerkey.modelSyncFromUpstream.useMutation({
		onSuccess: () => {
			invalidate();
			setPending(null);
			setMsg("Katalog tersinkron.");
		},
		onError: (e) => setMsg(e.message),
	});
	if (!settings)
		return (
			<KukerEmpty
				text="Pengaturan adapter belum terbaca."
				hint="Periksa koneksi adapter di tab Koneksi, lalu muat ulang halaman ini."
			/>
		);
	return (
		<div className="flex flex-col gap-4">
			<div
				className={tab ? "grid max-w-3xl gap-4" : "grid gap-4 xl:grid-cols-2"}
			>
				{tab !== "payment" && (
					<Card>
						<CardHeader>
							<CardTitle>Katalog</CardTitle>
							<CardDescription>
								Sumber katalog: {settings.catalog.source}
								{settings.catalog.generatedAt
									? ` · ${fmtDate(settings.catalog.generatedAt)}`
									: ""}{" "}
								· {fmtNum(settings.catalog.activeModels)}/
								{fmtNum(settings.catalog.models)} aktif ·{" "}
								{fmtNum(settings.catalog.missingCost)} tanpa modal (tidak
								dijual).
							</CardDescription>
						</CardHeader>
						<CardContent>
							<form
								className="flex flex-col gap-3"
								onSubmit={(e) => {
									e.preventDefault();
									const form = new FormData(e.currentTarget);
									const submitter = (e.nativeEvent as SubmitEvent)
										.submitter as HTMLButtonElement | null;
									setPending({
										markup: Number(form.get("markup")),
										action: submitter?.value === "sync" ? "sync" : "save",
									});
								}}
							>
								<Field label="Markup bawaan persen di atas modal">
									<Input
										name="markup"
										type="number"
										required
										min={0}
										step="any"
										defaultValue={settings.defaultMarkupPercent ?? 20}
									/>
								</Field>
								<div className="flex flex-wrap gap-2">
									<Button
										type="submit"
										name="action"
										value="save"
										disabled={update.isPending}
									>
										Simpan markup
									</Button>
									<Button
										type="submit"
										name="action"
										value="sync"
										variant="outline"
										disabled={sync.isPending}
									>
										Sinkron katalog
									</Button>
								</div>
								{msg ? (
									<p className="text-sm text-muted-foreground">{msg}</p>
								) : null}
							</form>
							<PendingConfirm
								open={pending !== null}
								title={
									pending?.action === "sync"
										? "Sinkron katalog?"
										: "Konfirmasi markup bawaan"
								}
								description={
									pending?.action === "sync"
										? "Ketersediaan model diperbarui, harga dipertahankan."
										: `Harga jual = modal + ${pending?.markup ?? ""}%, kecuali markup sendiri.`
								}
								confirmLabel={
									pending?.action === "sync" ? "Ya, sinkron" : "Ya, simpan"
								}
								onCancel={() => setPending(null)}
								onConfirm={() => {
									if (!pending) return;
									if (pending.action === "sync")
										sync.mutate({ markupPercent: pending.markup });
									else update.mutate({ defaultMarkupPercent: pending.markup });
								}}
							/>
						</CardContent>
					</Card>
				)}
				{tab !== "umum" && (
					<Card>
						<CardHeader>
							<CardTitle>Pembayaran</CardTitle>
							<CardDescription>
								Baca-saja di panel ini. Nilai diubah di konfigurasi server
								adapter.
							</CardDescription>
						</CardHeader>
						<CardContent className="flex flex-col">
							<SettingLine
								label="QRIS Sumopod"
								value={
									settings.payment.configured
										? `${settings.payment.environment === "sandbox" ? "Sandbox (uji)" : "Produksi"} tersambung`
										: "Belum dikonfigurasi"
								}
							/>
							<Separator />
							<SettingLine
								label="Isi saldo"
								value={`${fmtIdr(settings.payment.minTopupIdr)} sampai ${fmtIdr(settings.payment.maxTopupIdr)}`}
							/>
							<Separator />
							<SettingLine
								label="Playground"
								value={
									settings.playgroundConfigured
										? "Kunci playground terisi"
										: "Kunci playground belum diisi"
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
			<span
				className="min-w-0 truncate text-right text-sm text-muted-foreground"
				title={value}
			>
				{value}
			</span>
		</div>
	);
}
