// Kolektor metering KukerHub: agregasi catatan pemakaian manual per layanan
// per periode (YYYY-MM) dan status kuota terhadap paket. Murni (tanpa DB)
// supaya bisa dibuktikan lokal; sumber pemakaian otomatis belum tersambung,
// catatan masuk manual dari section Kuota & Metering.

export interface MeteringEntry {
	serviceId: string;
	period: string;
	bandwidthGb: number;
	storageGb: number;
	cpuPercent: number;
	createdAt?: string;
}

export interface PlanQuota {
	bandwidthGb: number;
	storageGb: number;
	cpuCores: number;
}

export type QuotaLevel = "ok" | "warning" | "exceeded" | "no-quota";

export interface MetricStatus {
	used: number;
	quota: number;
	percent: number | null;
	level: QuotaLevel;
}

export interface PeriodTotal {
	period: string;
	bandwidthGb: number;
	storageGb: number;
	cpuPercent: number;
	entries: number;
}

export interface ServiceMeteringSummary {
	serviceId: string;
	latestPeriod: string | null;
	series: PeriodTotal[];
	bandwidth: MetricStatus;
	storage: MetricStatus;
	cpu: MetricStatus;
	level: QuotaLevel;
	warnings: string[];
}

const levelRank: Record<QuotaLevel, number> = {
	"no-quota": 0,
	ok: 1,
	warning: 2,
	exceeded: 3,
};

export function metricStatus(used: number, quota: number): MetricStatus {
	if (!quota || quota <= 0) {
		return { used, quota: 0, percent: null, level: "no-quota" };
	}
	const percent = (used / quota) * 100;
	return {
		used,
		quota,
		percent: Math.round(percent * 10) / 10,
		level: percent > 100 ? "exceeded" : percent >= 80 ? "warning" : "ok",
	};
}

/** Jumlahkan semua entri per periode; CPU dirata-rata per periode. */
export function aggregatePeriods(entries: MeteringEntry[]): PeriodTotal[] {
	const byPeriod = new Map<
		string,
		{ bandwidthGb: number; storageGb: number; cpuSum: number; entries: number }
	>();
	for (const entry of entries) {
		const row = byPeriod.get(entry.period) ?? {
			bandwidthGb: 0,
			storageGb: 0,
			cpuSum: 0,
			entries: 0,
		};
		row.bandwidthGb += entry.bandwidthGb;
		row.storageGb += entry.storageGb;
		row.cpuSum += entry.cpuPercent;
		row.entries += 1;
		byPeriod.set(entry.period, row);
	}
	return [...byPeriod.entries()]
		.sort(([a], [b]) => a.localeCompare(b))
		.map(([period, row]) => ({
			period,
			bandwidthGb: row.bandwidthGb,
			storageGb: row.storageGb,
			cpuPercent:
				row.entries > 0 ? Math.round((row.cpuSum / row.entries) * 10) / 10 : 0,
			entries: row.entries,
		}));
}

export function summarizeServiceMetering(
	serviceId: string,
	entries: MeteringEntry[],
	plan: PlanQuota | null,
): ServiceMeteringSummary {
	const own = entries.filter((e) => e.serviceId === serviceId);
	const series = aggregatePeriods(own);
	const latest = series.at(-1) ?? null;
	const bandwidth = metricStatus(
		latest?.bandwidthGb ?? 0,
		plan?.bandwidthGb ?? 0,
	);
	const storage = metricStatus(latest?.storageGb ?? 0, plan?.storageGb ?? 0);
	// Kuota CPU paket dalam core; pemakaian dicatat persen dari 1 core penuh,
	// jadi batasnya cpuCores * 100 persen.
	const cpu = metricStatus(
		latest?.cpuPercent ?? 0,
		(plan?.cpuCores ?? 0) * 100,
	);
	const metrics: Array<[string, MetricStatus, string]> = [
		["Bandwidth", bandwidth, "GB"],
		["Storage", storage, "GB"],
		["CPU", cpu, "%"],
	];
	const warnings: string[] = [];
	let level: QuotaLevel = latest ? "ok" : "no-quota";
	for (const [label, metric, unit] of metrics) {
		if (levelRank[metric.level] > levelRank[level]) level = metric.level;
		if (metric.level === "exceeded") {
			warnings.push(
				`${label} melewati kuota: ${metric.used} dari ${metric.quota} ${unit} (${metric.percent}%).`,
			);
		} else if (metric.level === "warning") {
			warnings.push(
				`${label} mendekati kuota: ${metric.used} dari ${metric.quota} ${unit} (${metric.percent}%).`,
			);
		}
	}
	if (!latest) warnings.push("Belum ada catatan pemakaian untuk layanan ini.");
	return {
		serviceId,
		latestPeriod: latest?.period ?? null,
		series,
		bandwidth,
		storage,
		cpu,
		level,
		warnings,
	};
}
