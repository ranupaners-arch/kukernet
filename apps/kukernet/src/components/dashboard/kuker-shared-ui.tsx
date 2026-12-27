import type { LucideIcon } from "lucide-react";
import { Inbox, RotateCw, Search, TriangleAlert, X } from "lucide-react";
import type * as React from "react";
import type { ReactElement, ReactNode } from "react";
import { cloneElement, isValidElement, useId } from "react";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { cn } from "~/lib/utils";

// Komponen bersama admin KukerKey/KukerHub mengikuti pola native
// KukerNet (Projects/Monitoring): empty berikon di tengah, error
// berkartu + coba lagi, search berikon + hapus, pagination berinfo.

export function KukerEmpty({
	icon: Icon = Inbox,
	text,
	hint,
	action,
}: {
	icon?: LucideIcon;
	text: string;
	hint?: string;
	action?: ReactNode;
}) {
	return (
		<div className="flex min-h-40 flex-col items-center justify-center gap-2 px-4 py-10 text-center">
			<Icon aria-hidden className="size-8 text-muted-foreground" />
			<p className="text-sm font-medium text-muted-foreground">{text}</p>
			{hint ? (
				<p className="max-w-sm text-xs text-muted-foreground">{hint}</p>
			) : null}
			{action}
		</div>
	);
}

export function KukerError({
	message,
	onRetry,
}: {
	message: string;
	onRetry?: () => void;
}) {
	return (
		<div
			role="alert"
			className="flex flex-col items-center justify-center gap-2 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-10 text-center"
		>
			<TriangleAlert aria-hidden className="size-8 text-destructive" />
			<p className="text-sm font-medium">Data belum bisa dimuat.</p>
			<p className="max-w-md break-words text-xs text-muted-foreground">
				{message}
			</p>
			{onRetry ? (
				<Button
					type="button"
					variant="outline"
					className="mt-1 min-h-11 sm:min-h-10"
					onClick={onRetry}
				>
					<RotateCw aria-hidden />
					Coba lagi
				</Button>
			) : null}
		</div>
	);
}

export function KukerSearch({
	value,
	onChange,
	placeholder,
	label,
	className,
}: {
	value: string;
	onChange: (value: string) => void;
	placeholder: string;
	label: string;
	className?: string;
}) {
	return (
		<div className={cn("relative w-full max-w-sm min-w-0", className)}>
			<Search
				aria-hidden
				className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
			/>
			<Input
				type="search"
				value={value}
				onChange={(e) => onChange(e.target.value)}
				placeholder={placeholder}
				aria-label={label}
				className="h-11 pr-11 pl-9 sm:h-10"
			/>
			{value ? (
				<button
					type="button"
					aria-label="Hapus pencarian"
					title="Hapus pencarian"
					onClick={() => onChange("")}
					className="absolute top-1/2 right-0 flex size-11 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none sm:size-10"
				>
					<X aria-hidden className="size-4" />
				</button>
			) : null}
		</div>
	);
}

export function KukerPagination({
	page,
	total,
	pageSize,
	onPage,
}: {
	page: number;
	total: number;
	pageSize: number;
	onPage: (page: number) => void;
}) {
	const totalPages = Math.max(1, Math.ceil(total / pageSize));
	if (total <= pageSize) {
		return total > 0 ? (
			<p className="px-4 py-3 text-xs text-muted-foreground tabular-nums">
				Menampilkan {total} data.
			</p>
		) : null;
	}
	const safePage = Math.min(page, totalPages);
	return (
		<div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
			<p className="text-xs text-muted-foreground tabular-nums">
				Halaman {safePage} dari {totalPages} · {total} data
			</p>
			<div className="flex gap-2">
				<Button
					type="button"
					size="sm"
					variant="outline"
					className="min-h-11 sm:min-h-9"
					disabled={safePage <= 1}
					onClick={() => onPage(safePage - 1)}
				>
					Sebelumnya
				</Button>
				<Button
					type="button"
					size="sm"
					variant="outline"
					className="min-h-11 sm:min-h-9"
					disabled={safePage >= totalPages}
					onClick={() => onPage(safePage + 1)}
				>
					Berikutnya
				</Button>
			</div>
		</div>
	);
}

export function paginate<T>(rows: T[], page: number, pageSize: number) {
	const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
	const safePage = Math.min(Math.max(1, page), totalPages);
	return {
		page: safePage,
		totalPages,
		rows: rows.slice((safePage - 1) * pageSize, safePage * pageSize),
	};
}

// Field form: label terhubung htmlFor/id ke kontrol pertama.
export function KukerField({
	label,
	required,
	hint,
	error,
	children,
}: {
	label: string;
	required?: boolean;
	hint?: string;
	error?: string;
	children: ReactNode;
}) {
	const autoId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
	const child = isValidElement(children)
		? (children as ReactElement<Record<string, unknown>>)
		: null;
	const childId =
		child && typeof child.props.id === "string" ? child.props.id : autoId;
	const control = child
		? cloneElement(child, {
				id: childId,
				onInvalid: (e: React.InvalidEvent<HTMLInputElement>) => {
					const el = e.currentTarget;
					if (el.validity.valueMissing)
						el.setCustomValidity(`${label} wajib diisi.`);
					else if (el.validity.typeMismatch)
						el.setCustomValidity(`${label} formatnya tidak valid.`);
					else if (el.validity.rangeUnderflow || el.validity.rangeOverflow)
						el.setCustomValidity(`${label} di luar rentang yang diizinkan.`);
					else el.setCustomValidity("");
					const orig = child.props.onInvalid as
						| ((ev: React.InvalidEvent<HTMLInputElement>) => void)
						| undefined;
					orig?.(e);
				},
				onInput: (e: React.FormEvent<HTMLInputElement>) => {
					e.currentTarget.setCustomValidity("");
					const orig = child.props.onInput as
						| ((ev: React.FormEvent<HTMLInputElement>) => void)
						| undefined;
					orig?.(e);
				},
				"aria-invalid": error ? true : child.props["aria-invalid"],
				"aria-describedby": error
					? `${childId}-error`
					: hint
						? `${childId}-hint`
						: child.props["aria-describedby"],
			})
		: children;
	return (
		<div className="flex min-w-0 flex-col gap-1.5">
			<Label htmlFor={childId}>
				{label}
				{required ? (
					<span aria-hidden className="text-destructive">
						{" "}
						*
					</span>
				) : null}
			</Label>
			{control}
			{error ? (
				<p id={`${childId}-error`} className="text-xs text-destructive">
					{error}
				</p>
			) : hint ? (
				<p id={`${childId}-hint`} className="text-xs text-muted-foreground">
					{hint}
				</p>
			) : null}
		</div>
	);
}

const STATUS_ID: Record<string, { label: string; variant: string }> = {
	active: { label: "Aktif", variant: "green" },
	enabled: { label: "Aktif", variant: "green" },
	paid: { label: "Lunas", variant: "green" },
	online: { label: "Online", variant: "green" },
	provisioned: { label: "Container jalan", variant: "green" },
	yes: { label: "Aktif", variant: "green" },
	pending: { label: "Menunggu pembayaran", variant: "yellow" },
	unpaid: { label: "Belum dibayar", variant: "yellow" },
	open: { label: "Terbuka", variant: "yellow" },
	degraded: { label: "Terganggu", variant: "yellow" },
	suspended: { label: "Ditangguhkan", variant: "yellow" },
	answered: { label: "Dijawab", variant: "blue" },
	completed: { label: "Selesai", variant: "green" },
	closed: { label: "Selesai", variant: "blank" },
	stopped: { label: "Berhenti", variant: "blank" },
	inactive: { label: "Nonaktif", variant: "blank" },
	disabled: { label: "Nonaktif", variant: "blank" },
	no: { label: "Nonaktif", variant: "blank" },
	none: { label: "Belum dibuat", variant: "blank" },
	expired: { label: "Kedaluwarsa", variant: "red" },
	failed: { label: "Gagal", variant: "red" },
	error: { label: "Gagal", variant: "red" },
	down: { label: "Mati", variant: "red" },
	terminated: { label: "Container dihapus", variant: "blank" },
	cancelled: { label: "Dibatalkan", variant: "blank" },
	no_traffic: { label: "Belum ada trafik", variant: "blank" },
};

export function KukerStatusBadge({
	status,
	label,
}: {
	status: string;
	label?: string;
}) {
	const mapped = STATUS_ID[status.toLowerCase()];
	return (
		<Badge
			variant={
				(mapped?.variant ?? "blank") as
					| "green"
					| "yellow"
					| "red"
					| "blue"
					| "blank"
			}
			className="h-auto min-h-5 shrink-0 px-2 py-0.5 whitespace-nowrap"
		>
			{label ?? mapped?.label ?? status}
		</Badge>
	);
}

export const statusLabelId = (status: string) =>
	STATUS_ID[status.toLowerCase()]?.label ?? status;
