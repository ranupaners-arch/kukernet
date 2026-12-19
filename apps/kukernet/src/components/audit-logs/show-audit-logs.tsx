import { Download } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "~/components/ui/select";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "~/components/ui/table";
import { api, type RouterInputs } from "~/utils/api";

type Filters = Omit<RouterInputs["auditLog"]["export"], "from" | "to">;
type Action = NonNullable<Filters["action"]>;
type ResourceType = NonNullable<Filters["resourceType"]>;

const ACTIONS: Action[] = [
	"create",
	"update",
	"delete",
	"deploy",
	"redeploy",
	"cancel",
	"start",
	"stop",
	"reload",
	"rebuild",
	"restore",
	"run",
	"move",
	"import",
	"export",
	"download",
	"login",
	"logout",
];
const RESOURCE_TYPES: ResourceType[] = [
	"project",
	"environment",
	"service",
	"deployment",
	"domain",
	"certificate",
	"server",
	"sshKey",
	"registry",
	"gitProvider",
	"destination",
	"backup",
	"volumeBackup",
	"schedule",
	"notification",
	"port",
	"redirect",
	"security",
	"docker",
	"user",
	"customRole",
	"session",
	"settings",
];

const PAGE_SIZE = 50;
const ANY = "any";

const ACTION_TONE: Partial<
	Record<Action, "default" | "destructive" | "secondary">
> = {
	delete: "destructive",
	create: "default",
	deploy: "default",
};

const formatDate = (value: Date | string) =>
	new Date(value).toLocaleString(undefined, {
		dateStyle: "medium",
		timeStyle: "medium",
	});

const toCsv = (rows: Record<string, unknown>[]) => {
	const columns = [
		"createdAt",
		"userEmail",
		"userRole",
		"action",
		"resourceType",
		"resourceName",
		"resourceId",
		"metadata",
	];
	const cell = (value: unknown) => {
		const text =
			value instanceof Date ? value.toISOString() : String(value ?? "");
		return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
	};
	return [
		columns.join(","),
		...rows.map((row) => columns.map((c) => cell(row[c])).join(",")),
	].join("\n");
};

const download = (content: string, filename: string, type: string) => {
	const url = URL.createObjectURL(new Blob([content], { type }));
	const link = document.createElement("a");
	link.href = url;
	link.download = filename;
	link.click();
	URL.revokeObjectURL(url);
};

export const ShowAuditLogs = () => {
	const [filters, setFilters] = useState<Filters>({});
	const [page, setPage] = useState(0);
	const utils = api.useUtils();
	const { data, isLoading } = api.auditLog.all.useQuery({
		...filters,
		limit: PAGE_SIZE,
		offset: page * PAGE_SIZE,
	});

	const total = data?.total ?? 0;
	const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

	const setFilter = <K extends keyof Filters>(key: K, value: Filters[K]) => {
		setPage(0);
		setFilters((current) => ({ ...current, [key]: value || undefined }));
	};

	const exportAs = async (format: "csv" | "json") => {
		try {
			const { logs } = await utils.auditLog.export.fetch(filters);
			const stamp = new Date().toISOString().slice(0, 10);
			if (format === "csv") {
				download(toCsv(logs), `audit-log-${stamp}.csv`, "text/csv");
			} else {
				download(
					JSON.stringify(logs, null, 2),
					`audit-log-${stamp}.json`,
					"application/json",
				);
			}
		} catch (error) {
			toast.error((error as Error).message || "Export failed");
		}
	};

	return (
		<div className="flex flex-col gap-4">
			<div className="flex flex-wrap items-start justify-between gap-2">
				<div>
					<h2 className="text-xl font-semibold">Audit log</h2>
					<p className="text-sm text-muted-foreground">
						Who changed what in this organization, newest first.
					</p>
				</div>
				<div className="flex gap-2">
					<Button variant="outline" size="sm" onClick={() => exportAs("csv")}>
						<Download className="size-4" /> CSV
					</Button>
					<Button variant="outline" size="sm" onClick={() => exportAs("json")}>
						<Download className="size-4" /> JSON
					</Button>
				</div>
			</div>

			<div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
				<Input
					placeholder="User email"
					value={filters.userEmail ?? ""}
					onChange={(event) => setFilter("userEmail", event.target.value)}
				/>
				<Input
					placeholder="Resource name"
					value={filters.resourceName ?? ""}
					onChange={(event) => setFilter("resourceName", event.target.value)}
				/>
				<Select
					value={filters.action ?? ANY}
					onValueChange={(value) =>
						setFilter("action", value === ANY ? undefined : (value as Action))
					}
				>
					<SelectTrigger>
						<SelectValue placeholder="Action" />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value={ANY}>Any action</SelectItem>
						{ACTIONS.map((action) => (
							<SelectItem key={action} value={action}>
								{action}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
				<Select
					value={filters.resourceType ?? ANY}
					onValueChange={(value) =>
						setFilter(
							"resourceType",
							value === ANY ? undefined : (value as ResourceType),
						)
					}
				>
					<SelectTrigger>
						<SelectValue placeholder="Resource" />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value={ANY}>Any resource</SelectItem>
						{RESOURCE_TYPES.map((type) => (
							<SelectItem key={type} value={type}>
								{type}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</div>

			<div className="rounded-md border">
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>Time</TableHead>
							<TableHead>User</TableHead>
							<TableHead>Action</TableHead>
							<TableHead>Resource</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{isLoading ? (
							<TableRow>
								<TableCell
									colSpan={4}
									className="text-center text-muted-foreground"
								>
									Loading…
								</TableCell>
							</TableRow>
						) : data?.logs.length ? (
							data.logs.map((log) => (
								<TableRow key={log.id}>
									<TableCell className="whitespace-nowrap text-xs text-muted-foreground">
										{formatDate(log.createdAt)}
									</TableCell>
									<TableCell>
										<div className="text-sm">{log.userEmail}</div>
										<div className="text-xs text-muted-foreground">
											{log.userRole}
										</div>
									</TableCell>
									<TableCell>
										<Badge
											variant={ACTION_TONE[log.action as Action] ?? "secondary"}
										>
											{log.action}
										</Badge>
									</TableCell>
									<TableCell>
										<div className="text-sm">
											{log.resourceName || log.resourceId || "-"}
										</div>
										<div className="text-xs text-muted-foreground">
											{log.resourceType}
										</div>
									</TableCell>
								</TableRow>
							))
						) : (
							<TableRow>
								<TableCell
									colSpan={4}
									className="text-center text-muted-foreground"
								>
									No entries match these filters.
								</TableCell>
							</TableRow>
						)}
					</TableBody>
				</Table>
			</div>

			<div className="flex items-center justify-between text-sm text-muted-foreground">
				<span>
					{total} {total === 1 ? "entry" : "entries"}
				</span>
				<div className="flex items-center gap-2">
					<Button
						variant="outline"
						size="sm"
						disabled={page === 0}
						onClick={() => setPage(page - 1)}
					>
						Previous
					</Button>
					<span>
						Page {page + 1} of {pages}
					</span>
					<Button
						variant="outline"
						size="sm"
						disabled={page + 1 >= pages}
						onClick={() => setPage(page + 1)}
					>
						Next
					</Button>
				</div>
			</div>
		</div>
	);
};
