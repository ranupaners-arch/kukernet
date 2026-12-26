import {
	Area,
	AreaChart,
	Bar,
	BarChart,
	CartesianGrid,
	ComposedChart,
	Legend,
	Line,
	XAxis,
	YAxis,
} from "recharts";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "~/components/ui/card";
import {
	type ChartConfig,
	ChartContainer,
	ChartTooltip,
	ChartTooltipContent,
} from "~/components/ui/chart";

const fmtNum = (v: number) => new Intl.NumberFormat("id-ID").format(v);
const fmtCompact = (v: number) =>
	new Intl.NumberFormat("id-ID", {
		notation: "compact",
		maximumFractionDigits: 1,
	}).format(v);
const fmtDay = (v: string) => {
	const d = new Date(v);
	return Number.isNaN(d.getTime())
		? v
		: new Intl.DateTimeFormat("id-ID", {
				day: "numeric",
				month: "short",
			}).format(d);
};

export interface KukerKeyDay {
	bucket: string;
	requests: number;
	errors?: number;
	promptTokens: number;
	completionTokens: number;
	revenueIdr: number;
	upstreamCostIdr: number;
}

const trafficConfig = {
	requests: { label: "Request", color: "hsl(var(--chart-1))" },
	tokens: { label: "Token", color: "hsl(var(--chart-2))" },
	errors: { label: "Error", color: "hsl(var(--destructive))" },
} satisfies ChartConfig;

const moneyConfig = {
	pendapatan: { label: "Pendapatan (Rp)", color: "hsl(var(--chart-1))" },
	margin: { label: "Biaya provider (Rp)", color: "hsl(var(--chart-2))" },
} satisfies ChartConfig;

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
		hari: fmtDay(r.bucket),
		requests: r.requests,
		errors: r.errors ?? 0,
		tokens: r.promptTokens + r.completionTokens,
		pendapatan: Math.round(r.revenueIdr),
		margin: Math.round(r.upstreamCostIdr),
	}));
	return (
		<Card>
			<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
				<CardTitle>Grafik traffic {days} hari</CardTitle>
			</CardHeader>
			<CardContent className="flex flex-col gap-4 p-4 pt-0 sm:p-6 sm:pt-0">
				{rows.length === 0 ? (
					<p className="text-sm text-muted-foreground">
						Belum ada data traffic.
					</p>
				) : (
					<>
						<ChartContainer
							config={trafficConfig}
							className="aspect-auto h-[220px] w-full min-w-0 max-w-full overflow-hidden"
						>
							<AreaChart
								data={rows}
								margin={{ top: 8, left: 4, right: 8, bottom: 0 }}
							>
								<CartesianGrid vertical={false} />
								<XAxis
									dataKey="hari"
									tickLine={false}
									axisLine={false}
									tickMargin={8}
									minTickGap={24}
								/>
								<YAxis
									yAxisId="req"
									tickLine={false}
									axisLine={false}
									tickMargin={8}
									width={44}
									tickFormatter={(v: number) => fmtNum(v)}
								/>
								<YAxis
									yAxisId="tok"
									orientation="right"
									tickLine={false}
									axisLine={false}
									tickMargin={8}
									width={44}
									tickFormatter={(v: number) => fmtCompact(v)}
								/>
								<ChartTooltip content={<ChartTooltipContent />} />
								<Legend />
								<Area
									yAxisId="req"
									dataKey="requests"
									name="Request"
									stroke="var(--color-requests)"
									fill="var(--color-requests)"
									fillOpacity={0.25}
									isAnimationActive={false}
								/>
								<Area
									yAxisId="req"
									dataKey="errors"
									name="Error"
									stroke="var(--color-errors)"
									fill="var(--color-errors)"
									fillOpacity={0.35}
									isAnimationActive={false}
								/>
								<Area
									yAxisId="tok"
									dataKey="tokens"
									name="Token"
									stroke="var(--color-tokens)"
									fill="var(--color-tokens)"
									fillOpacity={0.15}
									isAnimationActive={false}
								/>
							</AreaChart>
						</ChartContainer>
						{showMoney && (
							<ChartContainer
								config={moneyConfig}
								className="aspect-auto h-[200px] w-full min-w-0 max-w-full overflow-hidden"
							>
								<ComposedChart
									data={rows}
									margin={{ top: 8, left: 4, right: 8, bottom: 0 }}
								>
									<CartesianGrid vertical={false} />
									<XAxis
										dataKey="hari"
										tickLine={false}
										axisLine={false}
										tickMargin={8}
										minTickGap={24}
									/>
									<YAxis
										tickLine={false}
										axisLine={false}
										tickMargin={8}
										width={52}
										tickFormatter={(v: number) => fmtNum(v)}
									/>
									<ChartTooltip content={<ChartTooltipContent />} />
									<Legend />
									<Bar
										dataKey="pendapatan"
										name="Pendapatan (Rp)"
										fill="var(--color-pendapatan)"
										radius={[3, 3, 0, 0]}
										isAnimationActive={false}
									/>
									<Line
										dataKey="margin"
										name="Biaya provider (Rp)"
										stroke="var(--color-margin)"
										strokeWidth={2}
										dot={false}
										isAnimationActive={false}
									/>
								</ComposedChart>
							</ChartContainer>
						)}
					</>
				)}
			</CardContent>
		</Card>
	);
}

const hubConfig = {
	pelanggan: { label: "Pelanggan baru", color: "hsl(var(--chart-1))" },
	layanan: { label: "Layanan baru", color: "hsl(var(--chart-2))" },
	tagihan: { label: "Tagihan dibuat", color: "hsl(var(--chart-3))" },
} satisfies ChartConfig;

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
	const rows: Array<{
		hari: string;
		pelanggan: number;
		layanan: number;
		tagihan: number;
	}> = [];
	const dayKey = (d: Date) => d.toISOString().slice(0, 10);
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
		const k = dayKey(d);
		const row = counts.get(k) ?? { pelanggan: 0, layanan: 0, tagihan: 0 };
		row[key] += 1;
		counts.set(k, row);
	};
	for (const c of customers) bump(c.createdAt, "pelanggan");
	for (const s of services) bump(s.createdAt, "layanan");
	for (const i of invoices) bump(i.createdAt, "tagihan");
	for (let i = days - 1; i >= 0; i--) {
		const d = new Date();
		d.setDate(d.getDate() - i);
		const row = counts.get(dayKey(d)) ?? {
			pelanggan: 0,
			layanan: 0,
			tagihan: 0,
		};
		rows.push({ hari: fmtDay(d.toISOString()), ...row });
	}
	return (
		<Card>
			<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
				<CardTitle>Aktivitas tercatat {days} hari</CardTitle>
				<CardDescription>
					Metering traffic otomatis belum tersambung.
				</CardDescription>
			</CardHeader>
			<CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
				<ChartContainer
					config={hubConfig}
					className="aspect-auto h-[220px] w-full min-w-0 max-w-full overflow-hidden"
				>
					<BarChart
						data={rows}
						margin={{ top: 8, left: 4, right: 8, bottom: 0 }}
					>
						<CartesianGrid vertical={false} />
						<XAxis
							dataKey="hari"
							tickLine={false}
							axisLine={false}
							tickMargin={8}
							minTickGap={24}
						/>
						<YAxis
							tickLine={false}
							axisLine={false}
							tickMargin={8}
							width={36}
							allowDecimals={false}
						/>
						<ChartTooltip content={<ChartTooltipContent />} />
						<Legend />
						<Bar
							dataKey="pelanggan"
							name="Pelanggan"
							fill="var(--color-pelanggan)"
							radius={[3, 3, 0, 0]}
							isAnimationActive={false}
						/>
						<Bar
							dataKey="layanan"
							name="Layanan"
							fill="var(--color-layanan)"
							radius={[3, 3, 0, 0]}
							isAnimationActive={false}
						/>
						<Bar
							dataKey="tagihan"
							name="Tagihan"
							fill="var(--color-tagihan)"
							radius={[3, 3, 0, 0]}
							isAnimationActive={false}
						/>
					</BarChart>
				</ChartContainer>
			</CardContent>
		</Card>
	);
}

const monitorConfig = {
	requests: { label: "Request", color: "hsl(var(--chart-1))" },
	errors: { label: "Error", color: "hsl(var(--destructive))" },
	latency: { label: "Latensi rata-rata (ms)", color: "hsl(var(--chart-2))" },
} satisfies ChartConfig;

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
			hari: fmtDay(r.bucket),
			requests: r.requests,
			errors: r.errors ?? 0,
			latency: l ? Math.round(l.sum / l.n) : 0,
		};
	});
	if (rows.every((r) => r.requests === 0)) return null;
	return (
		<Card>
			<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
				<CardTitle>Traffic, error, latensi 14 hari</CardTitle>
			</CardHeader>
			<CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
				<ChartContainer
					config={monitorConfig}
					className="aspect-auto h-[220px] w-full min-w-0 max-w-full overflow-hidden"
				>
					<ComposedChart
						data={rows}
						margin={{ top: 8, left: 4, right: 8, bottom: 0 }}
					>
						<CartesianGrid vertical={false} />
						<XAxis
							dataKey="hari"
							tickLine={false}
							axisLine={false}
							tickMargin={8}
							minTickGap={24}
						/>
						<YAxis
							yAxisId="req"
							tickLine={false}
							axisLine={false}
							tickMargin={8}
							width={40}
							allowDecimals={false}
						/>
						<YAxis
							yAxisId="ms"
							orientation="right"
							tickLine={false}
							axisLine={false}
							tickMargin={8}
							width={48}
							tickFormatter={(v: number) => fmtCompact(v)}
						/>
						<ChartTooltip content={<ChartTooltipContent />} />
						<Legend />
						<Bar
							yAxisId="req"
							dataKey="requests"
							name="Request"
							fill="var(--color-requests)"
							radius={[3, 3, 0, 0]}
							isAnimationActive={false}
						/>
						<Bar
							yAxisId="req"
							dataKey="errors"
							name="Error"
							fill="var(--color-errors)"
							radius={[3, 3, 0, 0]}
							isAnimationActive={false}
						/>
						<Line
							yAxisId="ms"
							dataKey="latency"
							name="Latensi rata-rata (ms)"
							stroke="var(--color-latency)"
							strokeWidth={2}
							dot={false}
							isAnimationActive={false}
						/>
					</ComposedChart>
				</ChartContainer>
			</CardContent>
		</Card>
	);
}
