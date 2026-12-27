import type { inferRouterOutputs } from "@trpc/server";
import { toast } from "sonner";
import type { AppRouter } from "@/server/api/root";
import { Badge } from "~/components/ui/badge";
import { Label } from "~/components/ui/label";
import { api } from "~/utils/api";

export type KukerHubDash =
	inferRouterOutputs<AppRouter>["kukerhub"]["dashboard"];
export type KukerHubSummary =
	inferRouterOutputs<AppRouter>["kukerhub"]["summary"];

export type ConfirmRequest = {
	title: string;
	description: string;
	actionLabel: string;
	onConfirm: () => void;
};
export type AskConfirm = (request: ConfirmRequest) => void;

export const selectCls =
	"flex h-10 w-full min-w-0 rounded-lg border border-input bg-transparent px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

export function Field({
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
			<Label>
				{label}
				{required ? <span className="text-destructive"> *</span> : null}
			</Label>
			{children}
		</div>
	);
}

export function Empty({ text }: { text: string }) {
	return (
		<p className="py-6 text-center text-sm text-muted-foreground">{text}</p>
	);
}

const STATUS_LABEL: Record<string, string> = {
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
	none: "Belum provisioning",
	provisioned: "Container jalan",
	terminated: "Container dihapus",
	error: "Provisioning error",
};

export function StatusBadge({ status }: { status: string }) {
	return (
		<Badge
			variant={
				["active", "paid", "yes", "provisioned"].includes(status)
					? "default"
					: status === "error"
						? "destructive"
						: "outline"
			}
			className="shrink-0 whitespace-nowrap"
		>
			{STATUS_LABEL[status] ?? status}
		</Badge>
	);
}

// Opsi mutasi bersama: refresh dashboard + toast hasil.
export function useKukerHubOpts() {
	const utils = api.useUtils();
	return (success: string) => ({
		onSuccess: () => {
			utils.kukerhub.dashboard.invalidate();
			toast.success(success);
		},
		onError: (e: { message: string }) => toast.error(e.message),
	});
}

export const customerNameOf = (d: KukerHubDash, id: string | null) =>
	d.customers.find((c) => c.id === id)?.name ?? "-";
export const planNameOf = (d: KukerHubDash, id: string) =>
	d.plans.find((p) => p.id === id)?.name ?? "-";
export const serviceLabelOf = (d: KukerHubDash, id: string | null) =>
	d.services.find((x) => x.id === id)?.label ?? "-";
