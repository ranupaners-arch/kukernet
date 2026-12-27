import type { ReactNode } from "react";
import { useRef, useState } from "react";
import {
	Area,
	AreaChart,
	Bar,
	BarChart,
	CartesianGrid,
	XAxis,
	YAxis,
} from "recharts";
import {
	Card,
	CardAction,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "~/components/ui/card";
import { ChartContainer, ChartTooltip } from "~/components/ui/chart";
import { formatChartTick, formatTimestamp } from "~/lib/utils";

export type MetricSeries = {
	key: string;
	label: string;
	color: string;
	axis?: "left" | "right";
	format?: (value: number) => string;
};

interface Props {
	title: string;
	description: string;
	data: Record<string, number>[];
	domain: [number, number];
	series: MetricSeries[];
	format: (value: number) => string;
	formatRight?: (value: number) => string;
	legend?: boolean;
	stacked?: boolean;
	lines?: boolean;
	yDomain?: [number, number | "auto"];
	action?: ReactNode;
	allowDecimals?: boolean;
	className?: string;
	// "click": informasi muncul saat chart diklik/diketuk (permintaan
	// Ranupane untuk chart gabungan Kuker), kotak/warna/isi sama persis
	// tooltip monitor, nilai 0 tetap tampil, urutan seri tetap.
	// Default hover = perilaku monitor native, tidak diubah.
	tooltipTrigger?: "hover" | "click";
	// Sumbu Y ringkas supaya tidak membuang lebar mobile (chart harian
	// labelnya pendek: angka/kompak). Monitor native tetap 84/52.
	compactAxis?: boolean;
	// Tooltip hanya tanggal (data harian), format id-ID Asia/Jakarta.
	dateOnlyTooltip?: boolean;
	// bar: data diskret per hari, tidak dihaluskan. step: tangga.
	variant?: "area" | "bar" | "step";
}

const PALETTE = [1, 2, 3, 4, 5].map((i) => `hsl(var(--chart-${i}))`);

export const seriesColor = (index: number) =>
	PALETTE[index] ?? `hsl(${(index * 137.5) % 360} 65% 55%)`;

export const formatBytes = (bytes: number) => {
	const units = ["B", "KB", "MB", "GB", "TB"];
	let value = bytes;
	let unit = 0;
	while (value >= 1024 && unit < units.length - 1) {
		value /= 1024;
		unit++;
	}
	const num = new Intl.NumberFormat("id-ID", {
		maximumFractionDigits: value >= 100 || unit === 0 ? 0 : 1,
		minimumFractionDigits: value >= 100 || unit === 0 ? 0 : 1,
	}).format(value);
	return `${num} ${units[unit]}`;
};

export const formatRate = (bytesPerSecond: number) =>
	`${formatBytes(bytesPerSecond)}/s`;

export const formatPercent = (value: number) =>
	`${new Intl.NumberFormat("id-ID", {
		minimumFractionDigits: 1,
		maximumFractionDigits: 1,
	}).format(value)}%`;

const dateOnlyFmt = new Intl.DateTimeFormat("id-ID", {
	day: "numeric",
	month: "short",
	year: "numeric",
	timeZone: "Asia/Jakarta",
});

export function MetricChart({
	title,
	description,
	data,
	domain,
	series,
	format,
	formatRight,
	legend,
	stacked,
	lines,
	yDomain = [0, "auto"],
	action,
	allowDecimals,
	className,
	tooltipTrigger = "hover",
	compactAxis,
	dateOnlyTooltip,
	variant = "area",
}: Props) {
	const config = Object.fromEntries(
		series.map((s) => [s.key, { label: s.label, color: s.color }]),
	);
	const hasRight = series.some((s) => s.axis === "right");
	const leftWidth = compactAxis ? 48 : hasRight ? 40 : 84;
	const rightWidth = compactAxis ? 48 : 52;
	const formatOf = (key: string) => {
		const item = series.find((s) => s.key === key);
		return (
			item?.format ?? (item?.axis === "right" ? formatRight : format) ?? format
		);
	};
	const wrapRef = useRef<HTMLDivElement | null>(null);
	const [clicked, setClicked] = useState<{
		index: number;
		x: number;
		y: number;
	} | null>(null);
	const clickMode = tooltipTrigger === "click";
	const ChartRoot = variant === "bar" ? BarChart : AreaChart;

	// Klik di mana pun (termasuk area sumbu kanan/kiri di luar plot)
	// dipetakan ke titik terdekat dengan clamp, jadi tanggalnya benar
	// (sebelumnya klik sumbu kanan menampilkan titik pertama).
	const handleClick = (event: React.MouseEvent<HTMLDivElement>) => {
		if (!clickMode || data.length === 0) return;
		const rect = wrapRef.current?.getBoundingClientRect();
		const width = rect?.width ?? 0;
		if (!rect || width === 0) return;
		const s = {
			chartX: event.clientX - rect.left,
			chartY: event.clientY - rect.top,
		};
		const plotLeft = leftWidth;
		const plotRight = width - (hasRight ? rightWidth : 0) - 8;
		const fraction =
			plotRight > plotLeft
				? Math.min(
						1,
						Math.max(0, (s.chartX - plotLeft) / (plotRight - plotLeft)),
					)
				: 0;
		const target = domain[0] + fraction * (domain[1] - domain[0]);
		let index = 0;
		let best = Number.POSITIVE_INFINITY;
		data.forEach((row, i) => {
			const diff = Math.abs((row.timestamp ?? 0) - target);
			if (diff < best) {
				best = diff;
				index = i;
			}
		});
		setClicked((prev) =>
			prev?.index === index
				? null
				: { index, x: s.chartX as number, y: s.chartY ?? 40 },
		);
	};

	const clickedRow = clicked ? data[clicked.index] : undefined;
	const tooltipLabel = (timestamp: number) =>
		dateOnlyTooltip
			? dateOnlyFmt.format(new Date(timestamp))
			: formatTimestamp(timestamp);

	return (
		<Card className={`bg-transparent ${className ?? ""}`}>
			<CardHeader className="pb-2">
				<CardTitle>{title}</CardTitle>
				<CardDescription>{description}</CardDescription>
				{action && <CardAction>{action}</CardAction>}
			</CardHeader>
			<CardContent className="px-2 sm:px-6">
				<div
					ref={wrapRef}
					className="relative"
					role={clickMode ? "img" : undefined}
					onClick={clickMode ? handleClick : undefined}
					aria-label={
						clickMode
							? `${title}. ${description}. Ketuk chart untuk melihat nilai per hari.`
							: undefined
					}
				>
					<ChartContainer
						config={config}
						className="aspect-auto h-[220px] w-full"
					>
						<ChartRoot
							data={data}
							margin={{ left: 0, right: 8, top: 8 }}
							style={clickMode ? { cursor: "pointer" } : undefined}
						>
							<defs>
								{series.map((s, i) => (
									<linearGradient
										key={s.key}
										id={`fill-${title.replace(/\W/g, "")}-${i}`}
										x1="0"
										y1="0"
										x2="0"
										y2="1"
									>
										<stop
											offset="5%"
											stopColor={s.color}
											stopOpacity={stacked ? 0.5 : 0.7}
										/>
										<stop
											offset="95%"
											stopColor={s.color}
											stopOpacity={stacked ? 0.3 : 0.05}
										/>
									</linearGradient>
								))}
							</defs>
							<CartesianGrid vertical={false} strokeOpacity={0.4} />
							<XAxis
								dataKey="timestamp"
								type="number"
								scale="time"
								domain={domain}
								tickLine={false}
								axisLine={false}
								tickMargin={8}
								minTickGap={40}
								tickFormatter={(value) => formatChartTick(value, domain)}
							/>
							<YAxis
								yAxisId="left"
								width={leftWidth}
								tickLine={false}
								axisLine={false}
								domain={yDomain}
								allowDecimals={allowDecimals}
								tickFormatter={(value) => format(value)}
							/>
							{hasRight && (
								<YAxis
									yAxisId="right"
									orientation="right"
									width={rightWidth}
									tickLine={false}
									axisLine={false}
									domain={[0, "auto"]}
									allowDecimals={allowDecimals}
									tickFormatter={(value) => (formatRight ?? format)(value)}
								/>
							)}
							{!clickMode && (
								<ChartTooltip
									cursor={{ strokeOpacity: 0.3 }}
									content={({ active, payload, label }) => {
										if (!active || !payload?.length) return null;
										const items = [...payload]
											.filter((item) => Number(item.value) > 0 || !stacked)
											.sort((a, b) => Number(b.value) - Number(a.value))
											.slice(0, 12);
										return (
											<div className="min-w-[180px] rounded-lg border bg-background p-2 text-xs shadow-xs">
												<p className="mb-1.5 font-medium">
													{formatTimestamp(label as number)}
												</p>
												{items.map((item) => (
													<div
														key={String(item.dataKey)}
														className="flex items-center justify-between gap-4"
													>
														<span className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
															<span
																className="size-2 shrink-0 rounded-[2px]"
																style={{ backgroundColor: item.color }}
															/>
															<span className="max-w-[200px] truncate">
																{config[String(item.dataKey)]?.label}
															</span>
														</span>
														<span className="font-mono font-medium">
															{formatOf(String(item.dataKey))(
																Number(item.value),
															)}
														</span>
													</div>
												))}
											</div>
										);
									}}
								/>
							)}
							{series.map((s, i) =>
								variant === "bar" ? (
									<Bar
										key={s.key}
										yAxisId={s.axis ?? "left"}
										dataKey={s.key}
										stackId={stacked ? "stack" : undefined}
										isAnimationActive={false}
										fill={s.color}
										radius={stacked ? 0 : [3, 3, 0, 0]}
									/>
								) : (
									<Area
										key={s.key}
										yAxisId={s.axis ?? "left"}
										dataKey={s.key}
										type={variant === "step" ? "stepAfter" : "monotone"}
										stackId={stacked ? "stack" : undefined}
										isAnimationActive={false}
										fill={
											lines
												? "none"
												: `url(#fill-${title.replace(/\W/g, "")}-${i})`
										}
										stroke={s.color}
										strokeWidth={stacked ? 1 : 2}
										activeDot={
											clickMode && clicked
												? { r: 3 }
												: clickMode
													? false
													: undefined
										}
									/>
								),
							)}
						</ChartRoot>
					</ChartContainer>
					{clickMode && clicked && clickedRow ? (
						<div
							role="status"
							className="absolute z-10 min-w-[180px] rounded-lg border bg-background p-2 text-xs shadow-xs"
							style={{
								left: Math.max(
									0,
									Math.min(
										clicked.x + 12,
										(wrapRef.current?.clientWidth ?? 320) - 196,
									),
								),
								top: Math.max(0, Math.min(clicked.y, 110)),
							}}
						>
							<p className="mb-1.5 font-medium">
								{tooltipLabel(clickedRow.timestamp ?? 0)}
							</p>
							{series.map((s) => (
								<div
									key={s.key}
									className="flex items-center justify-between gap-4"
								>
									<span className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
										<span
											aria-hidden
											className="size-2 shrink-0 rounded-[2px]"
											style={{ backgroundColor: s.color }}
										/>
										<span className="max-w-[200px] truncate">{s.label}</span>
									</span>
									<span className="font-mono font-medium">
										{formatOf(s.key)(Number(clickedRow[s.key] ?? 0))}
									</span>
								</div>
							))}
						</div>
					) : null}
				</div>
				{clickMode ? (
					<p className="px-2 pt-1 text-xs text-muted-foreground sm:px-0">
						Ketuk chart untuk melihat nilai per hari.
					</p>
				) : null}
				{legend && (
					<div className="flex flex-wrap justify-center gap-x-4 gap-y-1 px-2 pt-2 text-xs text-muted-foreground">
						{series.map((s) => (
							<span key={s.key} className="flex items-center gap-1.5">
								<span
									aria-hidden
									className="size-2 shrink-0 rounded-[2px]"
									style={{ backgroundColor: s.color }}
								/>
								{s.label}
							</span>
						))}
					</div>
				)}
			</CardContent>
		</Card>
	);
}
