import type { ReactNode } from "react";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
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
	return `${value.toFixed(value >= 100 || unit === 0 ? 0 : 1)} ${units[unit]}`;
};

export const formatRate = (bytesPerSecond: number) =>
	`${formatBytes(bytesPerSecond)}/s`;

export const formatPercent = (value: number) =>
	`${value < 10 ? value.toFixed(2) : value.toFixed(1)}%`;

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
}: Props) {
	const config = Object.fromEntries(
		series.map((s) => [s.key, { label: s.label, color: s.color }]),
	);
	const hasRight = series.some((s) => s.axis === "right");
	const formatOf = (key: string) => {
		const item = series.find((s) => s.key === key);
		return (
			item?.format ?? (item?.axis === "right" ? formatRight : format) ?? format
		);
	};

	return (
		<Card className={`bg-transparent ${className ?? ""}`}>
			<CardHeader className="pb-2">
				<CardTitle>{title}</CardTitle>
				<CardDescription>{description}</CardDescription>
				{legend && (
					<div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-xs text-muted-foreground">
						{series.map((s) => (
							<span key={s.key} className="flex items-center gap-1.5">
								<span
									className="size-2 shrink-0 rounded-[2px]"
									style={{ backgroundColor: s.color }}
								/>
								{s.label}
							</span>
						))}
					</div>
				)}
				{action && <CardAction>{action}</CardAction>}
			</CardHeader>
			<CardContent className="px-2 sm:px-6">
				<ChartContainer
					config={config}
					className="aspect-auto h-[220px] w-full"
				>
					<AreaChart data={data} margin={{ left: 0, right: 8, top: 8 }}>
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
							width={hasRight ? 40 : 84}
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
								width={52}
								tickLine={false}
								axisLine={false}
								domain={[0, "auto"]}
								allowDecimals={allowDecimals}
								tickFormatter={(value) => (formatRight ?? format)(value)}
							/>
						)}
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
													{formatOf(String(item.dataKey))(Number(item.value))}
												</span>
											</div>
										))}
									</div>
								);
							}}
						/>
						{series.map((s, i) => (
							<Area
								key={s.key}
								yAxisId={s.axis ?? "left"}
								dataKey={s.key}
								type="monotone"
								stackId={stacked ? "stack" : undefined}
								isAnimationActive={false}
								fill={
									lines ? "none" : `url(#fill-${title.replace(/\W/g, "")}-${i})`
								}
								stroke={s.color}
								strokeWidth={stacked ? 1 : 2}
							/>
						))}
					</AreaChart>
				</ChartContainer>
			</CardContent>
		</Card>
	);
}
