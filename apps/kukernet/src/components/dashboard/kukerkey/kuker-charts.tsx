import {
	MetricChart,
	seriesColor,
} from "~/components/dashboard/monitoring/server/metric-chart";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import {
	fmtCompact,
	fmtIdrPrecise,
	fmtNum,
	todayJakarta,
} from "~/lib/kuker-format";

export interface KukerKeyDay {
	bucket: string;
	requests: number;
	errors?: number;
	promptTokens: number;
	completionTokens: number;
	revenueIdr: number;
	upstreamCostIdr: number;
}

// Chart admin Kuker memakai komponen yang sama persis dengan monitoring
// KukerNet native (MetricChart + seriesColor(i) berurutan). Satu chart
// per kartu: metrik beda skala memakai sumbu kanan, bukan chart terpisah.
// Informasi muncul saat chart diklik.
const ts = (value: string) => {
	// Bucket harian "YYYY-MM-DD" (hari Asia/Jakarta): pakai tengah hari
	// WIB supaya tanggal tooltip/sumbu tidak geser karena UTC.
	const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
	if (match) {
		return Date.UTC(
			Number(match[1]),
			Number(match[2]) - 1,
			Number(match[3]),
			5,
		);
	}
	const t = new Date(value).getTime();
	return Number.isNaN(t) ? 0 : t;
};
const domainOf = (rows: Array<{ timestamp: number }>): [number, number] => [
	rows[0]?.timestamp ?? 0,
	rows[rows.length - 1]?.timestamp ?? 0,
];

export function KukerKeyTrafficChart({
	series,
	days = 14,
	showMoney = false,
}: {
	series: KukerKeyDay[];
	days?: number;
	showMoney?: boolean;
}) {
	const rows = series.slice(-days).map((r) => ({
		timestamp: ts(r.bucket),
		requests: r.requests,
		errors: r.errors ?? 0,
		tokens: r.promptTokens + r.completionTokens,
		pendapatan: r.revenueIdr,
		biaya: r.upstreamCostIdr,
	}));
	if (rows.length === 0) {
		return (
			<Card>
				<CardHeader>
					<CardTitle>Traffic {days} hari</CardTitle>
				</CardHeader>
				<CardContent>
					<p className="text-sm text-muted-foreground">
						Belum ada data traffic.
					</p>
				</CardContent>
			</Card>
		);
	}
	return (
		<MetricChart
			title={`Traffic ${days} hari`}
			description={
				showMoney
					? "Request, error, token, pendapatan, dan biaya per hari"
					: "Request, error, dan token per hari"
			}
			data={rows}
			domain={domainOf(rows)}
			series={[
				{ key: "requests", label: "Request", color: seriesColor(0) },
				{ key: "errors", label: "Error", color: seriesColor(1) },
				{
					key: "tokens",
					label: "Token",
					color: seriesColor(2),
					axis: "right",
					format: (v) => fmtCompact(v),
				},
				...(showMoney
					? [
							{
								key: "pendapatan",
								label: "Pendapatan",
								color: seriesColor(3),
								format: (v: number) => fmtIdrPrecise(v),
							},
							{
								key: "biaya",
								label: "Biaya provider",
								color: seriesColor(4),
								format: (v: number) => fmtIdrPrecise(v),
							},
						]
					: []),
			]}
			format={(v) => fmtNum(v)}
			formatRight={(v) => fmtCompact(v)}
			legend
			allowDecimals={false}
			tooltipTrigger="click"
			dateOnlyTooltip
		/>
	);
}

export function KukerHubActivityChart({
	customers,
	services,
	invoices,
	days = 14,
}: {
	customers: Array<{ createdAt: string | Date | null }>;
	services: Array<{ createdAt: string | Date | null }>;
	invoices: Array<{ createdAt: string | Date | null }>;
	days?: number;
}) {
	const counts = new Map<
		string,
		{ pelanggan: number; layanan: number; tagihan: number }
	>();
	const bump = (
		v: string | Date | null,
		key: "pelanggan" | "layanan" | "tagihan",
	) => {
		if (!v) return;
		const d = new Date(v);
		if (Number.isNaN(d.getTime())) return;
		const k = todayJakarta(d);
		const row = counts.get(k) ?? { pelanggan: 0, layanan: 0, tagihan: 0 };
		row[key] += 1;
		counts.set(k, row);
	};
	for (const c of customers) bump(c.createdAt, "pelanggan");
	for (const s of services) bump(s.createdAt, "layanan");
	for (const i of invoices) bump(i.createdAt, "tagihan");
	const rows = [];
	for (let i = days - 1; i >= 0; i--) {
		// Tanggal hari Asia/Jakarta, timestamp tengah hari WIB.
		const day = todayJakarta(new Date(Date.now() - i * 86400e3));
		const row = counts.get(day) ?? { pelanggan: 0, layanan: 0, tagihan: 0 };
		rows.push({ timestamp: ts(day), ...row });
	}
	return (
		<MetricChart
			title={`Aktivitas ${days} hari`}
			description="Pelanggan, layanan, dan tagihan baru per hari"
			data={rows}
			domain={domainOf(rows)}
			series={[
				{
					key: "pelanggan",
					label: "Pelanggan baru",
					color: seriesColor(0),
				},
				{
					key: "layanan",
					label: "Layanan baru",
					color: seriesColor(1),
				},
				{
					key: "tagihan",
					label: "Tagihan dibuat",
					color: seriesColor(2),
				},
			]}
			format={(v) => fmtNum(v)}
			legend
			stacked
			allowDecimals={false}
			tooltipTrigger="click"
			dateOnlyTooltip
		/>
	);
}

export function KukerKeyMonitorChart({
	series,
	logs,
}: {
	series: KukerKeyDay[];
	logs: Array<{ createdAt: string; latencyMs: number }>;
}) {
	const lat = new Map<string, { sum: number; n: number }>();
	for (const log of logs) {
		if (!log.latencyMs) continue;
		const k = log.createdAt.slice(0, 10);
		const row = lat.get(k) ?? { sum: 0, n: 0 };
		row.sum += log.latencyMs;
		row.n += 1;
		lat.set(k, row);
	}
	const rows = series.slice(-14).map((r) => {
		const l = lat.get(r.bucket.slice(0, 10));
		return {
			timestamp: ts(r.bucket),
			requests: r.requests,
			errors: r.errors ?? 0,
			latency: l ? Math.round(l.sum / l.n) : 0,
		};
	});
	if (rows.every((r) => r.requests === 0)) return null;
	return (
		<MetricChart
			title="Traffic 14 hari"
			description="Request, error, dan latensi rata-rata per hari"
			data={rows}
			domain={domainOf(rows)}
			series={[
				{ key: "requests", label: "Request", color: seriesColor(0) },
				{ key: "errors", label: "Error", color: seriesColor(1) },
				{
					key: "latency",
					label: "Latensi rata-rata",
					color: seriesColor(2),
					axis: "right",
					format: (v) => `${fmtCompact(v)} ms`,
				},
			]}
			format={(v) => fmtNum(v)}
			formatRight={(v) => `${fmtCompact(v)} ms`}
			legend
			allowDecimals={false}
			tooltipTrigger="click"
			dateOnlyTooltip
		/>
	);
}
