import type { inferRouterOutputs } from "@trpc/server";
import { toast } from "sonner";
import type { AppRouter } from "@/server/api/root";
import {
	KukerEmpty,
	KukerField,
	KukerStatusBadge,
} from "~/components/dashboard/kuker-shared-ui";
import { api } from "~/utils/api";

export type KukerHubDash =
	inferRouterOutputs<AppRouter>["kukerhub"]["dashboard"];
export type KukerHubSummary =
	inferRouterOutputs<AppRouter>["kukerhub"]["summary"];

export type ConfirmRequest = {
	title: string;
	description: string;
	actionLabel: string;
	destructive?: boolean;
	onConfirm: () => Promise<unknown> | unknown;
};
export type AskConfirm = (request: ConfirmRequest) => void;

export const selectCls =
	"flex h-11 sm:h-10 w-full min-w-0 rounded-lg border border-input bg-transparent px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

export function Field(props: {
	label: string;
	required?: boolean;
	hint?: string;
	children: React.ReactNode;
}) {
	return <KukerField {...props} />;
}

export function Empty({
	text,
	hint,
	action,
}: {
	text: string;
	hint?: string;
	action?: React.ReactNode;
}) {
	return <KukerEmpty text={text} hint={hint} action={action} />;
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
	none: "Container belum dibuat",
	provisioned: "Container jalan",
	suspended_container: "Container ditangguhkan",
	terminated: "Container dihapus",
	error: "Container gagal dibuat",
};

export function StatusBadge({ status }: { status: string }) {
	return <KukerStatusBadge status={status} label={STATUS_LABEL[status]} />;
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
