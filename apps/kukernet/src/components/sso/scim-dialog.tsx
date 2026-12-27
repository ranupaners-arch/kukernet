"use client";

import copy from "copy-to-clipboard";
import { Copy, Trash2 } from "lucide-react";
import { type ReactNode, useState } from "react";
import { toast } from "sonner";
import { DialogAction } from "~/components/shared/dialog-action";
import { Button } from "~/components/ui/button";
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
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "~/components/ui/table";
import { api } from "~/utils/api";
import { useUrl } from "~/utils/hooks/use-url";

interface Props {
	children: ReactNode;
}

const messageOf = (err: unknown, fallback: string) =>
	err instanceof Error ? err.message : fallback;

function CopyField({ label, value }: { label: string; value: string }) {
	return (
		<div className="grid gap-1.5">
			<Label>{label}</Label>
			<div className="flex gap-2">
				{/* ph-no-capture keeps secrets out of session replay */}
				<Input
					readOnly
					value={value}
					className="ph-no-capture font-mono text-xs"
				/>
				<Button
					type="button"
					variant="outline"
					size="icon"
					aria-label={`Copy ${label}`}
					onClick={() => {
						copy(value);
						toast.success(`${label} copied`);
					}}
				>
					<Copy className="size-4" />
				</Button>
			</div>
		</div>
	);
}

export const ScimDialog = ({ children }: Props) => {
	const utils = api.useUtils();
	const baseURL = useUrl();
	const [open, setOpen] = useState(false);
	const [name, setName] = useState("");
	const [issued, setIssued] = useState<{ id: string; token: string } | null>(
		null,
	);

	const { data: providers = [], isPending } = api.scim.listProviders.useQuery(
		undefined,
		{ enabled: open },
	);
	const generate = api.scim.generateToken.useMutation();
	const remove = api.scim.deleteProvider.useMutation();

	const refresh = () => utils.scim.listProviders.invalidate();

	const create = async () => {
		const providerId = name.trim().toLowerCase();
		if (!providerId) return;
		try {
			const res = await generate.mutateAsync({ providerId });
			setIssued({ id: res.providerId, token: res.scimToken });
			setName("");
			await refresh();
		} catch (err) {
			toast.error(messageOf(err, "Failed to generate SCIM token"));
		}
	};

	const drop = async (providerId: string) => {
		try {
			await remove.mutateAsync({ providerId });
			toast.success("SCIM provider removed");
			await refresh();
		} catch (err) {
			toast.error(messageOf(err, "Failed to delete SCIM provider"));
		}
	};

	return (
		<Dialog
			open={open}
			onOpenChange={(next) => {
				setOpen(next);
				if (!next) setIssued(null); // the token is only shown once
			}}
		>
			<DialogTrigger asChild>{children}</DialogTrigger>
			<DialogContent className="sm:max-w-[560px]">
				<DialogHeader>
					<DialogTitle>SCIM provisioning</DialogTitle>
					<DialogDescription>
						Let your identity provider create, update and deactivate users
						automatically.
					</DialogDescription>
				</DialogHeader>

				<div className="grid gap-4">
					<CopyField
						label="SCIM 2.0 endpoint"
						value={`${baseURL || "{baseURL}"}/api/auth/scim/v2`}
					/>

					{issued && (
						<div className="grid gap-1 rounded-md border border-amber-500/40 p-3">
							<CopyField
								label={`Bearer token (${issued.id})`}
								value={issued.token}
							/>
							<p className="text-xs text-muted-foreground">
								Copy it now. It will not be shown again.
							</p>
						</div>
					)}

					<div className="grid gap-1.5">
						<Label htmlFor="scim-name">New connection</Label>
						<div className="flex gap-2">
							<Input
								id="scim-name"
								className="font-mono text-sm"
								placeholder="okta, entra, jumpcloud"
								value={name}
								onChange={(e) => setName(e.target.value)}
								onKeyDown={(e) => {
									if (e.key === "Enter") {
										e.preventDefault();
										create();
									}
								}}
							/>
							<Button
								isLoading={generate.isPending}
								disabled={!name.trim()}
								onClick={create}
							>
								Generate token
							</Button>
						</div>
						<p className="text-xs text-muted-foreground">
							Lowercase letters, numbers and dashes.
						</p>
					</div>

					{isPending ? (
						<p className="text-sm text-muted-foreground">Loading...</p>
					) : providers.length === 0 ? (
						<p className="text-center text-sm text-muted-foreground">
							No SCIM connections yet.
						</p>
					) : (
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Connection</TableHead>
									<TableHead className="w-12" />
								</TableRow>
							</TableHeader>
							<TableBody>
								{providers.map((p) => (
									<TableRow key={p.id}>
										<TableCell className="font-mono text-sm">
											{p.providerId}
										</TableCell>
										<TableCell>
											<DialogAction
												title="Remove SCIM connection"
												description={`Remove "${p.providerId}"? Provisioned users stay, but the identity provider can no longer sync.`}
												onClick={() => drop(p.providerId)}
											>
												<Button
													variant="ghost"
													size="icon"
													aria-label="Remove connection"
													disabled={remove.isPending}
												>
													<Trash2 className="size-4" />
												</Button>
											</DialogAction>
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					)}
				</div>

				<DialogFooter>
					<Button variant="outline" onClick={() => setOpen(false)}>
						Close
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
};
