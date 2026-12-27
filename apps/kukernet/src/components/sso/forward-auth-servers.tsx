"use client";

import { Copy, Dices, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { DnsHelperModal } from "~/components/dashboard/application/domains/dns-helper-modal";
import { showCertificateConflictsHint } from "~/components/dashboard/settings/servers/actions/fix-certificate-conflicts";
import { AlertBlock } from "~/components/shared/alert-block";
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
} from "~/components/ui/dialog";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "~/components/ui/select";
import { Switch } from "~/components/ui/switch";
import { api } from "~/utils/api";

type CertType = "none" | "letsencrypt" | "custom";
type ProxyState = "running" | "stopped" | "unknown";

type ServerEntry = {
	serverId: string | null;
	name: string;
	ipAddress: string | null;
	status: ProxyState;
	authDomain: string | null;
	https: boolean;
	certificateType: string;
	customCertResolver: string | null;
	callbackUrl: string | null;
};

const STATE_LABEL: Record<ProxyState, string> = {
	running: "Running",
	stopped: "Not deployed",
	unknown: "Unknown",
};

const messageOf = (err: unknown, fallback: string) =>
	err instanceof Error ? err.message : fallback;

function ServerRow({
	entry,
	onDeploy,
}: {
	entry: ServerEntry;
	onDeploy: (entry: ServerEntry, save: () => Promise<boolean>) => void;
}) {
	const utils = api.useUtils();
	const { data: hostIp } = api.settings.getIp.useQuery();
	const saveDomain = api.forwardAuth.setAuthDomain.useMutation();
	const removeProxy = api.forwardAuth.removeOnServer.useMutation();
	const generate = api.domain.generateDomain.useMutation();

	const [host, setHost] = useState(entry.authDomain ?? "");
	const [https, setHttps] = useState(entry.https);
	const [cert, setCert] = useState<CertType>(entry.certificateType as CertType);
	const [resolver, setResolver] = useState(entry.customCertResolver ?? "");

	const save = async () => {
		const authDomain = host.trim();
		if (!authDomain) {
			toast.error("Enter an auth domain first");
			return false;
		}
		if (https && cert === "custom" && !resolver.trim()) {
			toast.error("Enter the custom certificate resolver");
			return false;
		}
		try {
			const res = await saveDomain.mutateAsync({
				serverId: entry.serverId,
				authDomain,
				https,
				certificateType: cert,
				customCertResolver: resolver.trim() || undefined,
			});
			showCertificateConflictsHint(res.certificateConflicts);
			return true;
		} catch (err) {
			toast.error(messageOf(err, "Error saving auth domain"));
			return false;
		}
	};

	const remove = async () => {
		try {
			await removeProxy.mutateAsync({ serverId: entry.serverId });
			await utils.forwardAuth.serverStatus.invalidate();
			toast.success("Authentication proxy removed");
		} catch (err) {
			toast.error(messageOf(err, "Error removing proxy"));
		}
	};

	const suggestDomain = async () => {
		try {
			const generated = await generate.mutateAsync({
				appName: "auth",
				serverId: entry.serverId ?? undefined,
			});
			setHost(generated);
			setHttps(false);
			setCert("none");
		} catch (err) {
			toast.error(messageOf(err, "Error generating domain"));
		}
	};

	const copyCallback = () => {
		if (!entry.callbackUrl) return;
		navigator.clipboard.writeText(entry.callbackUrl);
		toast.success("Callback URL copied");
	};

	return (
		<div className="grid gap-3 rounded-md border p-4">
			<div className="flex items-center justify-between gap-2">
				<span className="text-sm font-medium">{entry.name}</span>
				<div className="flex items-center gap-2">
					<Badge variant={entry.status === "running" ? "default" : "secondary"}>
						{STATE_LABEL[entry.status]}
					</Badge>
					{entry.status === "running" && (
						<DialogAction
							title="Remove authentication proxy"
							description="Domains on this server protected with SSO will stop requiring authentication until re-enabled. Continue?"
							onClick={remove}
						>
							<Button
								variant="ghost"
								size="sm"
								isLoading={removeProxy.isPending}
							>
								Remove
							</Button>
						</DialogAction>
					)}
				</div>
			</div>

			<div className="grid gap-3 sm:grid-cols-[1fr_auto]">
				<div className="grid gap-1.5">
					<Label>Auth domain</Label>
					<div className="flex gap-2">
						<Input
							className="font-mono text-sm"
							placeholder="auth.acme.com"
							value={host}
							onChange={(e) => setHost(e.target.value)}
						/>
						{host && !host.includes("sslip.io") && (
							<DnsHelperModal
								domain={{ host, https }}
								serverIp={entry.ipAddress ?? hostIp?.toString() ?? undefined}
							/>
						)}
						<Button
							aria-label="Generate sslip.io domain"
							type="button"
							variant="secondary"
							size="icon"
							title="Generate sslip.io domain"
							isLoading={generate.isPending}
							onClick={suggestDomain}
						>
							<Dices className="size-4" />
						</Button>
					</div>
				</div>
				<div className="grid gap-1.5">
					<Label>HTTPS</Label>
					<div className="flex h-9 items-center">
						<Switch
							checked={https}
							onCheckedChange={(on) => {
								setHttps(on);
								setCert(on ? "letsencrypt" : "none");
							}}
						/>
					</div>
				</div>
			</div>

			{https && (
				<div className="grid gap-1.5">
					<Label>Certificate provider</Label>
					<Select value={cert} onValueChange={(v) => setCert(v as CertType)}>
						<SelectTrigger>
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value="none">
								None (TLS terminated upstream)
							</SelectItem>
							<SelectItem value="letsencrypt">Let's Encrypt</SelectItem>
							<SelectItem value="custom">Custom resolver</SelectItem>
						</SelectContent>
					</Select>
					{cert === "custom" && (
						<Input
							placeholder="Certificate resolver name"
							value={resolver}
							onChange={(e) => setResolver(e.target.value)}
						/>
					)}
				</div>
			)}

			{entry.callbackUrl && (
				<div className="grid gap-1.5">
					<Label>Callback URL (register once in your identity provider)</Label>
					<div className="flex gap-2">
						<Input
							readOnly
							className="font-mono text-xs"
							value={entry.callbackUrl}
						/>
						<Button
							aria-label="Salin"
							type="button"
							variant="outline"
							size="icon"
							onClick={copyCallback}
						>
							<Copy className="size-4" />
						</Button>
					</div>
				</div>
			)}

			<div className="flex justify-end">
				<Button
					size="sm"
					disabled={!host.trim()}
					onClick={() => onDeploy(entry, save)}
				>
					Deploy
				</Button>
			</div>
		</div>
	);
}

function DeployDialog({
	target,
	saveFirst,
	onClose,
}: {
	target: ServerEntry | null;
	saveFirst: (() => Promise<boolean>) | null;
	onClose: () => void;
}) {
	const utils = api.useUtils();
	const [providerId, setProviderId] = useState("");
	const { data: providers } = api.forwardAuth.listProviders.useQuery(
		undefined,
		{ enabled: !!target },
	);
	const deploy = api.forwardAuth.deployOnServer.useMutation();
	const available = providers ?? [];

	const close = () => {
		setProviderId("");
		onClose();
	};

	const run = async () => {
		if (!target || !providerId) return;
		if (saveFirst && !(await saveFirst())) return;
		try {
			await deploy.mutateAsync({ serverId: target.serverId, providerId });
			await utils.forwardAuth.serverStatus.invalidate();
			toast.success("Authentication proxy deployed");
			close();
		} catch (err) {
			toast.error(messageOf(err, "Error deploying proxy"));
		}
	};

	return (
		<Dialog open={!!target} onOpenChange={(open) => !open && close()}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>Deploy authentication proxy</DialogTitle>
					<DialogDescription>
						Deploys the proxy on {target?.name} using an OIDC provider.
					</DialogDescription>
				</DialogHeader>
				{available.length === 0 && (
					<AlertBlock type="warning">
						No OIDC providers configured. Register one first.
					</AlertBlock>
				)}
				<div className="grid gap-1.5">
					<Label>Identity provider</Label>
					<Select
						value={providerId}
						onValueChange={setProviderId}
						disabled={available.length === 0}
					>
						<SelectTrigger>
							<SelectValue placeholder="Select a provider" />
						</SelectTrigger>
						<SelectContent>
							{available.map((p) => (
								<SelectItem key={p.providerId} value={p.providerId}>
									{p.providerId} · {p.issuer}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
				<DialogFooter>
					<Button
						isLoading={deploy.isPending}
						disabled={!providerId}
						onClick={run}
					>
						Deploy
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

export const ForwardAuthServers = () => {
	const { data: servers, isPending } = api.forwardAuth.serverStatus.useQuery(
		undefined,
		{ refetchOnWindowFocus: false, staleTime: 30_000 },
	);
	const [pending, setPending] = useState<{
		entry: ServerEntry;
		save: () => Promise<boolean>;
	} | null>(null);

	return (
		<Card className="bg-transparent">
			<CardHeader>
				<CardTitle as="h1" className="flex items-center gap-2 text-xl">
					<ShieldCheck className="size-5" />
					Application Authentication
				</CardTitle>
				<CardDescription>
					Every server gets its own authentication domain and proxy. Set the
					domain, register its callback URL in your identity provider, then
					deploy the proxy. Only OIDC providers work; SAML is not supported.
				</CardDescription>
			</CardHeader>
			<CardContent className="grid gap-4">
				{isPending ? (
					<p className="py-6 text-center text-sm text-muted-foreground">
						Checking servers...
					</p>
				) : (
					servers?.map((entry) => (
						<ServerRow
							key={entry.serverId ?? "local"}
							entry={entry}
							onDeploy={(e, save) => setPending({ entry: e, save })}
						/>
					))
				)}
			</CardContent>
			<DeployDialog
				target={pending?.entry ?? null}
				saveFirst={pending?.save ?? null}
				onClose={() => setPending(null)}
			/>
		</Card>
	);
};
