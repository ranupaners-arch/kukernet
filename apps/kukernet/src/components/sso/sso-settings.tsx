"use client";

import { KeyRound, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { DialogAction } from "~/components/shared/dialog-action";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import {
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
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "~/components/ui/table";
import { api } from "~/utils/api";
import { useUrl } from "~/utils/hooks/use-url";
import { RegisterOidcDialog } from "./register-oidc-dialog";
import { RegisterSamlDialog } from "./register-saml-dialog";
import { ScimDialog } from "./scim-dialog";

const messageOf = (err: unknown, fallback: string) =>
	err instanceof Error ? err.message : fallback;

function OriginsDialog({
	open,
	onOpenChange,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const utils = api.useUtils();
	const { data: origins = [] } = api.sso.getTrustedOrigins.useQuery(undefined, {
		enabled: open,
	});
	const add = api.sso.addTrustedOrigin.useMutation();
	const remove = api.sso.removeTrustedOrigin.useMutation();
	const rename = api.sso.updateTrustedOrigin.useMutation();

	const [draft, setDraft] = useState("");
	const [editing, setEditing] = useState<{ from: string; to: string } | null>(
		null,
	);

	// Runs a mutation, reports the outcome, and refreshes the list.
	const run = async (
		task: () => Promise<unknown>,
		done: string,
		failed: string,
	) => {
		try {
			await task();
			toast.success(done);
			await utils.sso.getTrustedOrigins.invalidate();
			return true;
		} catch (err) {
			toast.error(messageOf(err, failed));
			return false;
		}
	};

	const addDraft = async () => {
		const origin = draft.trim();
		if (!origin) return;
		if (
			await run(
				() => add.mutateAsync({ origin }),
				"Trusted origin added",
				"Failed to add trusted origin",
			)
		) {
			setDraft("");
		}
	};

	const saveEdit = async () => {
		if (!editing) return;
		const to = editing.to.trim();
		if (!to) return setEditing(null);
		if (
			await run(
				() => rename.mutateAsync({ oldOrigin: editing.from, newOrigin: to }),
				"Trusted origin updated",
				"Failed to update trusted origin",
			)
		) {
			setEditing(null);
		}
	};

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>Trusted origins</DialogTitle>
					<DialogDescription>
						Origins allowed for SSO callbacks. A provider's issuer must be
						listed here before it can be changed.
					</DialogDescription>
				</DialogHeader>

				<div className="flex gap-2">
					<Input
						placeholder="https://idp.example.com"
						value={draft}
						onChange={(e) => setDraft(e.target.value)}
						onKeyDown={(e) => e.key === "Enter" && addDraft()}
					/>
					<Button isLoading={add.isPending} onClick={addDraft}>
						Add
					</Button>
				</div>

				{origins.length === 0 ? (
					<p className="py-4 text-center text-sm text-muted-foreground">
						No trusted origins.
					</p>
				) : (
					<ul className="grid gap-2">
						{origins.map((origin) => (
							<li key={origin} className="flex items-center gap-2">
								{editing?.from === origin ? (
									<>
										<Input
											value={editing.to}
											onChange={(e) =>
												setEditing({ from: origin, to: e.target.value })
											}
										/>
										<Button
											size="sm"
											isLoading={rename.isPending}
											onClick={saveEdit}
										>
											Save
										</Button>
										<Button
											size="sm"
											variant="ghost"
											onClick={() => setEditing(null)}
										>
											Cancel
										</Button>
									</>
								) : (
									<>
										<span className="flex-1 truncate font-mono text-sm">
											{origin}
										</span>
										<Button
											size="icon"
											variant="ghost"
											aria-label="Edit origin"
											onClick={() => setEditing({ from: origin, to: origin })}
										>
											<Pencil className="size-4" />
										</Button>
										<Button
											size="icon"
											variant="ghost"
											aria-label="Remove origin"
											disabled={remove.isPending}
											onClick={() =>
												run(
													() => remove.mutateAsync({ origin }),
													"Trusted origin removed",
													"Failed to remove trusted origin",
												)
											}
										>
											<Trash2 className="size-4" />
										</Button>
									</>
								)}
							</li>
						))}
					</ul>
				)}

				<DialogFooter>
					<Button variant="outline" onClick={() => onOpenChange(false)}>
						Close
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

type Provider = {
	providerId: string;
	issuer: string;
	domain: string;
	oidcConfig: string | null;
	samlConfig: string | null;
};

function ProviderDetails({
	provider,
	onClose,
}: {
	provider: Provider | null;
	onClose: () => void;
}) {
	const baseURL = useUrl();
	if (!provider) return null;
	const saml = !!provider.samlConfig;
	const callback = `${baseURL || "{baseURL}"}/api/auth/sso/${saml ? "saml2/callback" : "callback"}/${provider.providerId}`;
	const rows: [string, string][] = [
		["Provider ID", provider.providerId],
		["Issuer", provider.issuer],
		["Domains", provider.domain.split(",").join(", ")],
		[saml ? "ACS URL" : "Redirect URI", callback],
	];
	return (
		<Dialog open onOpenChange={(open) => !open && onClose()}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{provider.providerId}</DialogTitle>
					<DialogDescription>
						Register the {saml ? "ACS URL" : "redirect URI"} in your identity
						provider.
					</DialogDescription>
				</DialogHeader>
				<dl className="grid gap-3 text-sm">
					{rows.map(([label, value]) => (
						<div key={label}>
							<dt className="text-xs text-muted-foreground">{label}</dt>
							<dd className="break-all font-mono">{value}</dd>
						</div>
					))}
				</dl>
			</DialogContent>
		</Dialog>
	);
}

export const SSOSettings = () => {
	const utils = api.useUtils();
	const { data: providers, isPending } = api.sso.listProviders.useQuery();
	const remove = api.sso.deleteProvider.useMutation();
	const [originsOpen, setOriginsOpen] = useState(false);
	const [details, setDetails] = useState<Provider | null>(null);

	const drop = async (providerId: string) => {
		try {
			await remove.mutateAsync({ providerId });
			toast.success("Provider removed");
			await utils.sso.listProviders.invalidate();
		} catch (err) {
			toast.error(messageOf(err, "Failed to remove provider"));
		}
	};

	return (
		<>
			<CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
				<div>
					<CardTitle as="h1" className="flex items-center gap-2 text-xl">
						<KeyRound className="size-5 text-muted-foreground" />
						Single Sign-On
					</CardTitle>
					<CardDescription>
						Let people sign in with your identity provider (OIDC or SAML).
					</CardDescription>
				</div>
				<div className="flex flex-wrap gap-2">
					<Button variant="outline" onClick={() => setOriginsOpen(true)}>
						Manage origins
					</Button>
					<ScimDialog>
						<Button variant="outline">Manage SCIM</Button>
					</ScimDialog>
					<RegisterOidcDialog>
						<Button>
							<Plus className="mr-1 size-4" />
							OIDC
						</Button>
					</RegisterOidcDialog>
					<RegisterSamlDialog>
						<Button>
							<Plus className="mr-1 size-4" />
							SAML
						</Button>
					</RegisterSamlDialog>
				</div>
			</CardHeader>

			<CardContent>
				{isPending ? (
					<p className="py-6 text-center text-sm text-muted-foreground">
						Loading...
					</p>
				) : !providers?.length ? (
					<p className="py-6 text-center text-sm text-muted-foreground">
						No SSO providers registered yet.
					</p>
				) : (
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Provider</TableHead>
								<TableHead>Type</TableHead>
								<TableHead>Domains</TableHead>
								<TableHead className="w-48" />
							</TableRow>
						</TableHeader>
						<TableBody>
							{providers.map((p) => {
								const saml = !!p.samlConfig;
								const Editor = saml ? RegisterSamlDialog : RegisterOidcDialog;
								return (
									<TableRow key={p.providerId}>
										<TableCell>
											<div className="font-medium">{p.providerId}</div>
											<div className="max-w-64 truncate text-xs text-muted-foreground">
												{p.issuer}
											</div>
										</TableCell>
										<TableCell>
											<Badge variant="outline">{saml ? "SAML" : "OIDC"}</Badge>
										</TableCell>
										<TableCell className="text-sm">
											{p.domain.split(",").join(", ")}
										</TableCell>
										<TableCell className="flex justify-end gap-1">
											<Button
												variant="ghost"
												size="sm"
												onClick={() => setDetails(p)}
											>
												Details
											</Button>
											<Editor providerId={p.providerId}>
												<Button variant="ghost" size="sm">
													Edit
												</Button>
											</Editor>
											<DialogAction
												title="Remove SSO provider"
												description={`Remove "${p.providerId}"? Users will no longer be able to sign in through it.`}
												onClick={() => drop(p.providerId)}
											>
												<Button
													variant="ghost"
													size="sm"
													className="text-destructive hover:text-destructive"
													disabled={remove.isPending}
												>
													Remove
												</Button>
											</DialogAction>
										</TableCell>
									</TableRow>
								);
							})}
						</TableBody>
					</Table>
				)}
			</CardContent>

			<OriginsDialog open={originsOpen} onOpenChange={setOriginsOpen} />
			<ProviderDetails provider={details} onClose={() => setDetails(null)} />
		</>
	);
};
