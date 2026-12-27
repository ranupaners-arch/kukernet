import { useState } from "react";
import { toast } from "sonner";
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
import { fmtDateOnly } from "~/lib/kuker-format";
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
				<CardTitle>Layanan ({d.services.length})</CardTitle>
				<CardDescription>
					Layanan dibuat pelanggan saat memesan. {s.provisioning.health.note}
				</CardDescription>
			</CardHeader>
			<CardContent>
				{d.services.length === 0 ? (
					<Empty text="Belum ada layanan." />
				) : (
					d.services.map((x) => (
						<div key={x.id} className="border-b py-3 last:border-0">
							<div className="flex flex-wrap items-center justify-between gap-2">
								<div className="min-w-0">
									<p className="truncate text-sm font-medium">{x.label}</p>
									<p className="truncate text-xs text-muted-foreground">
										{customerNameOf(d, x.customerId)} ·{" "}
										{planNameOf(d, x.planId)} · {fmtDateOnly(x.startDate)}{" "}
										sampai {fmtDateOnly(x.dueDate)}
									</p>
								</div>
								<div className="flex flex-wrap items-center gap-2">
									<StatusBadge status={x.status} />
									<StatusBadge status={x.provisionStatus} />
								</div>
							</div>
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
											serviceProvision.mutate({ id: x.id, action: "create" })
										}
									>
										Provisioning container
									</Button>
								) : (
									<>
										{x.provisionStatus === "suspended" ? (
											<Button
												size="sm"
												disabled={serviceProvision.isPending}
												onClick={() =>
													serviceProvision.mutate({
														id: x.id,
														action: "unsuspend",
													})
												}
											>
												Unsuspend
											</Button>
										) : (
											<Button
												size="sm"
												variant="outline"
												disabled={serviceProvision.isPending}
												onClick={() =>
													serviceProvision.mutate({
														id: x.id,
														action: "suspend",
													})
												}
											>
												Suspend
											</Button>
										)}
										<Button
											size="sm"
											variant="outline"
											disabled={serviceProvision.isPending}
											onClick={() =>
												askConfirm({
													title: `Terminate container ${x.label}?`,
													description:
														"Container dihapus. Catatan layanan, tagihan, dan pemakaian tetap.",
													actionLabel: "Terminate",
													onConfirm: () =>
														serviceProvision.mutate({
															id: x.id,
															action: "terminate",
														}),
												})
											}
										>
											Terminate
										</Button>
									</>
								)}
								{(["active", "suspended", "stopped"] as const).map((st) => (
									<Button
										key={st}
										size="sm"
										variant={x.status === st ? "default" : "outline"}
										disabled={serviceStatus.isPending}
										onClick={() => {
											if (st === "stopped" && x.status !== "stopped") {
												askConfirm({
													title: `Hentikan layanan ${x.label}?`,
													description:
														"Dicatat berhenti. Container tidak ikut terhapus.",
													actionLabel: "Berhenti",
													onConfirm: () =>
														serviceStatus.mutate({ id: x.id, status: st }),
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
	);
}

export function DomainSection({ d }: { d: KukerHubDash }) {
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
			toast.success(
				r.result.available
					? `${r.result.domain} kemungkinan tersedia menurut RDAP.`
					: `${r.result.domain} terdaftar${r.result.registrar ? ` di ${r.result.registrar}` : ""}.`,
			);
		},
		onError: (e) => toast.error(e.message),
	});
	return (
		<div className="flex flex-col gap-4">
			<Card>
				<CardHeader>
					<CardTitle>Cek domain</CardTitle>
					<CardDescription>Pembelian domain belum tersambung.</CardDescription>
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
							name="domain"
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
					<CardTitle>Domain tercatat ({d.domains.length})</CardTitle>
				</CardHeader>
				<CardContent>
					{d.domains.length === 0 ? (
						<Empty text="Belum ada domain tercatat." />
					) : (
						d.domains.map((x) => (
							<div key={x.id} className="border-b py-3 last:border-0">
								<div className="flex flex-wrap items-center justify-between gap-2">
									<div className="min-w-0">
										<p className="truncate text-sm font-medium">{x.domain}</p>
										<p className="truncate text-xs text-muted-foreground">
											{serviceLabelOf(d, x.serviceId)} · kedaluwarsa{" "}
											{fmtDateOnly(x.expiresAt)}
											{x.registrar ? ` · registrar ${x.registrar}` : ""}
										</p>
									</div>
									<StatusBadge status={x.status} />
								</div>
								<div className="mt-2 flex flex-wrap gap-2">
									<Button
										size="sm"
										variant="outline"
										disabled={domainCheckSaved.isPending}
										onClick={() => domainCheckSaved.mutate({ id: x.id })}
									>
										Cek RDAP
									</Button>
								</div>
							</div>
						))
					)}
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
									"Storage",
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
										? `Periode terakhir ${summary.latestPeriod}`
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
										<Progress value={Math.min(100, percent ?? 0)} />
									</div>
								))}
							</CardContent>
						</Card>
					);
				})
			)}
			<Card>
				<CardHeader>
					<CardTitle>Catatan pemakaian ({d.metering.length})</CardTitle>
				</CardHeader>
				<CardContent>
					{d.metering.length === 0 ? (
						<Empty text="Belum ada catatan pemakaian." />
					) : (
						d.metering.map((m) => (
							<div
								key={m.id}
								className="flex flex-wrap items-center justify-between gap-2 border-b py-2.5 last:border-0"
							>
								<p className="min-w-0 truncate text-sm font-medium">
									{serviceLabelOf(d, m.serviceId)}
								</p>
								<p className="text-xs text-muted-foreground">
									{m.period} · bandwidth {m.bandwidthGb} GB · storage{" "}
									{m.storageGb} GB · CPU {m.cpuPercent}%
								</p>
							</div>
						))
					)}
				</CardContent>
			</Card>
		</div>
	);
}
