import { Pencil, ShieldCheck, Trash2, Users } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { DialogAction } from "~/components/shared/dialog-action";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "~/components/ui/card";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "~/components/ui/dialog";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "~/components/ui/popover";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "~/components/ui/select";
import { Switch } from "~/components/ui/switch";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "~/components/ui/table";
import { Textarea } from "~/components/ui/textarea";
import { api } from "~/utils/api";

type PermissionMap = Record<string, string[]>;

// Resources the organization plugin manages itself; never offered here.
const INTERNAL = new Set(["organization", "invitation", "team", "ac"]);
const NAME_PATTERN = /^[a-zA-Z0-9_-]+$/;

const errorText = (err: unknown, fallback: string) => {
	if (!(err instanceof Error)) return fallback;
	try {
		const parsed = JSON.parse(err.message);
		return Array.isArray(parsed) && parsed[0]?.message
			? parsed[0].message
			: err.message;
	} catch {
		return err.message;
	}
};

// "envVars" -> "Env Vars"
const humanize = (key: string) =>
	key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, (c) => c.toUpperCase());

const splitDomains = (text: string) => [
	...new Set(
		text
			.split(/[\s,]+/)
			.map((d) => d.trim().toLowerCase())
			.filter(Boolean),
	),
];

interface RoleDialogProps {
	roleName?: string;
	initialPermissions?: PermissionMap;
	initialAllowedDomains?: string[];
	initialRequireHttps?: boolean;
	onSuccess: () => void;
}

function RoleDialog({
	roleName,
	initialPermissions,
	initialAllowedDomains,
	initialRequireHttps,
	onSuccess,
}: RoleDialogProps) {
	const editing = roleName !== undefined;
	const [open, setOpen] = useState(false);
	const [name, setName] = useState("");
	const [permissions, setPermissions] = useState<PermissionMap>({});
	const [domainsText, setDomainsText] = useState("");
	const [httpsOnly, setHttpsOnly] = useState(false);

	const { data: statements } = api.customRole.getStatements.useQuery(
		undefined,
		{ enabled: open },
	);
	const create = api.customRole.create.useMutation();
	const update = api.customRole.update.useMutation();
	const pending = create.isPending || update.isPending;

	const onOpenChange = (next: boolean) => {
		if (next) {
			setName(roleName ?? "");
			setPermissions({ ...(initialPermissions ?? {}) });
			setDomainsText((initialAllowedDomains ?? []).join("\n"));
			setHttpsOnly(initialRequireHttps ?? false);
		}
		setOpen(next);
	};

	const flip = (resource: string, action: string) =>
		setPermissions((prev) => {
			const list = prev[resource] ?? [];
			return {
				...prev,
				[resource]: list.includes(action)
					? list.filter((a) => a !== action)
					: [...list, action],
			};
		});

	const submit = async () => {
		if (!NAME_PATTERN.test(name) || name.length > 50) {
			toast.error(
				"Role name: 1-50 characters, letters, numbers, hyphens and underscores only",
			);
			return;
		}
		const allowedDomains = splitDomains(domainsText);
		const shared = {
			permissions,
			allowedDomains,
			requireHttps: allowedDomains.length > 0 && httpsOnly,
		};
		try {
			if (editing) {
				await update.mutateAsync({
					roleName,
					newRoleName: name !== roleName ? name : undefined,
					...shared,
				});
			} else {
				await create.mutateAsync({ roleName: name, ...shared });
			}
			toast.success(`Role "${name}" ${editing ? "updated" : "created"}`);
			setOpen(false);
			onSuccess();
		} catch (err) {
			toast.error(errorText(err, "Error saving role"));
		}
	};

	const resources = Object.entries(statements ?? {}).filter(
		([key]) => !INTERNAL.has(key),
	);

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogTrigger asChild>
				{editing ? (
					<Button variant="ghost" size="icon" aria-label="Edit role">
						<Pencil className="size-4" />
					</Button>
				) : (
					<Button>Create role</Button>
				)}
			</DialogTrigger>
			<DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
				<DialogHeader>
					<DialogTitle>{editing ? `Edit ${roleName}` : "New role"}</DialogTitle>
					<DialogDescription>
						Choose what members with this role are allowed to do.
					</DialogDescription>
				</DialogHeader>

				<div className="grid gap-4">
					<div className="grid gap-1.5">
						<Label htmlFor="role-name">Name</Label>
						<Input
							id="role-name"
							value={name}
							onChange={(e) => setName(e.target.value)}
							placeholder="developer"
						/>
					</div>

					<div className="grid gap-1.5">
						<Label htmlFor="role-domains">Allowed domains (optional)</Label>
						<Textarea
							id="role-domains"
							rows={2}
							value={domainsText}
							onChange={(e) => setDomainsText(e.target.value)}
							placeholder="*.lab.example.com"
						/>
						<p className="text-xs text-muted-foreground">
							One wildcard per line. Members can only use domains matching these
							patterns.
						</p>
						<div className="flex items-center gap-2">
							<Switch
								id="role-https"
								checked={httpsOnly}
								onCheckedChange={setHttpsOnly}
								disabled={splitDomains(domainsText).length === 0}
							/>
							<Label htmlFor="role-https">Require HTTPS on those domains</Label>
						</div>
					</div>

					<div className="grid gap-3 sm:grid-cols-2">
						{resources.map(([resource, actions]) => (
							<fieldset key={resource} className="rounded-md border p-3">
								<legend className="px-1 text-sm font-medium">
									{humanize(resource)}
								</legend>
								<div className="grid gap-2">
									{actions.map((action) => {
										const id = `${resource}-${action}`;
										return (
											<div key={id} className="flex items-center gap-2">
												<Switch
													id={id}
													checked={
														permissions[resource]?.includes(action) ?? false
													}
													onCheckedChange={() => flip(resource, action)}
												/>
												<Label htmlFor={id} className="text-xs">
													{humanize(action)}
												</Label>
											</div>
										);
									})}
								</div>
							</fieldset>
						))}
					</div>
				</div>

				<DialogFooter>
					<Button isLoading={pending} onClick={submit}>
						{editing ? "Save changes" : "Create role"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

function MemberCount({ roleName, total }: { roleName: string; total: number }) {
	const [open, setOpen] = useState(false);
	const { data: members, isLoading } = api.customRole.membersByRole.useQuery(
		{ roleName },
		{ enabled: open },
	);
	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger asChild>
				<Button variant="outline" size="sm" className="gap-1">
					<Users className="size-3" />
					{total}
				</Button>
			</PopoverTrigger>
			<PopoverContent className="w-64 p-2" align="start">
				{isLoading ? (
					<p className="p-2 text-xs text-muted-foreground">Loading...</p>
				) : members?.length ? (
					<ul className="grid gap-1">
						{members.map((m) => (
							<li key={m.id} className="px-2 py-1 text-xs">
								<span className="block truncate font-medium">
									{[m.firstName, m.lastName].filter(Boolean).join(" ") ||
										m.email}
								</span>
								<span className="block truncate text-muted-foreground">
									{m.email}
								</span>
							</li>
						))}
					</ul>
				) : (
					<p className="p-2 text-xs text-muted-foreground">No members.</p>
				)}
			</PopoverContent>
		</Popover>
	);
}

function DefaultRole({ roleNames }: { roleNames: string[] }) {
	const utils = api.useUtils();
	const { data: me } = api.user.get.useQuery();
	const { data: org } = api.organization.active.useQuery();
	const save = api.organization.update.useMutation();
	const [picked, setPicked] = useState<string>();

	if (me?.role !== "owner" || !org) return null;

	const saved = org.defaultRole ?? "member";
	const value = picked ?? saved;

	const apply = async () => {
		try {
			await save.mutateAsync({
				organizationId: org.id,
				name: org.name,
				logo: org.logo ?? undefined,
				defaultRole: value,
			});
			toast.success("Default role updated");
			utils.organization.active.invalidate();
		} catch (err) {
			toast.error(errorText(err, "Error updating default role"));
		}
	};

	return (
		<div className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3">
			<div>
				<p className="text-sm font-medium">Default role</p>
				<p className="text-xs text-muted-foreground">
					Given to users joining through SSO and preselected for invitations.
				</p>
			</div>
			<div className="flex items-center gap-2">
				<Select value={value} onValueChange={setPicked}>
					<SelectTrigger className="w-40">
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						{["member", "admin", ...roleNames].map((r) => (
							<SelectItem key={r} value={r}>
								{r}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
				<Button
					size="sm"
					isLoading={save.isPending}
					disabled={value === saved}
					onClick={apply}
				>
					Save
				</Button>
			</div>
		</div>
	);
}

function RoleList() {
	const { data: roles, isPending, refetch } = api.customRole.all.useQuery();
	const remove = api.customRole.remove.useMutation();

	const drop = async (roleName: string) => {
		try {
			await remove.mutateAsync({ roleName });
			toast.success(`Role "${roleName}" deleted`);
			refetch();
		} catch (err) {
			toast.error(errorText(err, "Error deleting role"));
		}
	};

	if (isPending) {
		return <p className="text-sm text-muted-foreground">Loading...</p>;
	}

	return (
		<div className="grid gap-4">
			<DefaultRole roleNames={(roles ?? []).map((r) => r.role)} />
			<div className="flex justify-end">
				<RoleDialog onSuccess={refetch} />
			</div>
			{!roles?.length ? (
				<p className="py-6 text-center text-sm text-muted-foreground">
					No custom roles yet.
				</p>
			) : (
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>Role</TableHead>
							<TableHead>Permissions</TableHead>
							<TableHead>Domains</TableHead>
							<TableHead>Members</TableHead>
							<TableHead className="w-24" />
						</TableRow>
					</TableHeader>
					<TableBody>
						{roles.map((r) => {
							const granted = Object.values(r.permissions).reduce(
								(sum, list) => sum + list.length,
								0,
							);
							return (
								<TableRow key={r.role}>
									<TableCell className="font-medium">{r.role}</TableCell>
									<TableCell>{granted}</TableCell>
									<TableCell>
										{r.allowedDomains.length ? (
											<Badge variant="secondary">
												{r.allowedDomains.length}
												{r.requireHttps ? " · HTTPS" : ""}
											</Badge>
										) : (
											<span className="text-muted-foreground">Any</span>
										)}
									</TableCell>
									<TableCell>
										<MemberCount roleName={r.role} total={r.memberCount} />
									</TableCell>
									<TableCell className="flex justify-end">
										<RoleDialog
											roleName={r.role}
											initialPermissions={r.permissions}
											initialAllowedDomains={r.allowedDomains}
											initialRequireHttps={r.requireHttps}
											onSuccess={refetch}
										/>
										<DialogAction
											title="Delete role"
											description={`Delete "${r.role}"? Roles with assigned members cannot be deleted.`}
											onClick={() => drop(r.role)}
										>
											<Button
												variant="ghost"
												size="icon"
												aria-label="Delete role"
											>
												<Trash2 className="size-4" />
											</Button>
										</DialogAction>
									</TableCell>
								</TableRow>
							);
						})}
					</TableBody>
				</Table>
			)}
		</div>
	);
}

export const ManageCustomRoles = () => (
	<Card className="mx-auto h-full w-full max-w-5xl">
		<CardHeader>
			<CardTitle as="h1" className="flex items-center gap-2 text-xl">
				<ShieldCheck className="size-6 text-muted-foreground" />
				Custom Roles
			</CardTitle>
			<CardDescription>
				Create roles with fine-grained permissions.
			</CardDescription>
		</CardHeader>
		<CardContent className="border-t pt-6">
			<RoleList />
		</CardContent>
	</Card>
);
