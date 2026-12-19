"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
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
import { Textarea } from "~/components/ui/textarea";
import { api } from "~/utils/api";
import { useUrl } from "~/utils/hooks/use-url";

interface RegisterOidcDialogProps {
	providerId?: string;
	children: React.ReactNode;
}

const DEFAULT_SCOPES = "openid email profile";

type Claims = {
	id: string;
	email: string;
	emailVerified: string;
	name: string;
	image: string;
};

type FormState = {
	providerId: string;
	issuer: string;
	domains: string;
	clientId: string;
	clientSecret: string;
	scopes: string;
	claims: Claims;
};

// Entra ID's userinfo endpoint exposes `email` but not `preferred_username`.
const claimsFor = (issuer: string): Claims => ({
	id: "sub",
	email: "email",
	emailVerified: "email_verified",
	name: issuer.includes("login.microsoftonline.com")
		? "name"
		: "preferred_username",
	image: issuer.includes("login.microsoftonline.com") ? "" : "picture",
});

const blank: FormState = {
	providerId: "",
	issuer: "",
	domains: "",
	clientId: "",
	clientSecret: "",
	scopes: DEFAULT_SCOPES,
	claims: claimsFor(""),
};

const formSchema = z.object({
	providerId: z.string().trim().min(1, "Provider ID is required"),
	issuer: z.string().trim().url("Issuer must be a valid URL"),
	domains: z.string().refine((v) => splitList(v).length > 0, {
		message: "At least one domain is required",
	}),
	clientId: z.string().trim().min(1, "Client ID is required"),
	clientSecret: z.string().min(1, "Client secret is required"),
	claims: z.object({
		id: z.string().trim().min(1, "User ID claim is required"),
		email: z.string().trim().min(1, "Email claim is required"),
		name: z.string().trim().min(1, "Name claim is required"),
	}),
});

function splitList(text: string): string[] {
	return text
		.split(/[\s,]+/)
		.map((s) => s.trim())
		.filter(Boolean);
}

/** Reads the stored provider JSON back into form fields. */
function fromStored(row: {
	providerId: string;
	issuer: string;
	domain: string;
	oidcConfig: string | null;
}): FormState {
	let cfg: {
		clientId?: string;
		clientSecret?: string;
		scopes?: string[];
		mapping?: Partial<Claims>;
	} = {};
	try {
		cfg = row.oidcConfig ? JSON.parse(row.oidcConfig) : {};
	} catch {
		// keep defaults
	}
	const base = claimsFor(row.issuer);
	return {
		providerId: row.providerId,
		issuer: row.issuer,
		domains: row.domain.split(",").join("\n"),
		clientId: cfg.clientId ?? "",
		clientSecret: cfg.clientSecret ?? "",
		scopes: cfg.scopes?.length ? cfg.scopes.join(" ") : DEFAULT_SCOPES,
		claims: {
			id: cfg.mapping?.id ?? base.id,
			email: cfg.mapping?.email ?? base.email,
			emailVerified: cfg.mapping?.emailVerified ?? "",
			name: cfg.mapping?.name ?? base.name,
			image: cfg.mapping?.image ?? "",
		},
	};
}

export function RegisterOidcDialog({
	providerId,
	children,
}: RegisterOidcDialogProps) {
	const editing = !!providerId;
	const utils = api.useUtils();
	const baseURL = useUrl();
	const [open, setOpen] = useState(false);
	const [form, setForm] = useState<FormState>(blank);

	const { data: stored } = api.sso.one.useQuery(
		{ providerId: providerId ?? "" },
		{ enabled: editing && open },
	);
	const register = api.sso.register.useMutation();
	const update = api.sso.update.useMutation();
	const busy = register.isPending || update.isPending;

	useEffect(() => {
		if (open && stored) setForm(fromStored(stored));
	}, [open, stored]);

	const patch = (changes: Partial<FormState>) =>
		setForm((prev) => ({ ...prev, ...changes }));
	const patchClaim = (key: keyof Claims, value: string) =>
		setForm((prev) => ({ ...prev, claims: { ...prev.claims, [key]: value } }));

	const changeIssuer = (issuer: string) =>
		// While registering, claim defaults follow the issuer.
		editing
			? patch({ issuer })
			: patch({ issuer, claims: claimsFor(issuer) });

	const submit = async () => {
		const checked = formSchema.safeParse(form);
		if (!checked.success) {
			toast.error(checked.error.issues[0]?.message ?? "Invalid form");
			return;
		}
		const scopes = splitList(form.scopes);
		const { claims } = form;
		const payload = {
			providerId: form.providerId.trim(),
			issuer: form.issuer.trim(),
			domains: splitList(form.domains),
			oidcConfig: {
				clientId: form.clientId.trim(),
				clientSecret: form.clientSecret,
				scopes: scopes.length ? scopes : DEFAULT_SCOPES.split(" "),
				pkce: true,
				mapping: {
					id: claims.id.trim(),
					email: claims.email.trim(),
					name: claims.name.trim(),
					...(claims.emailVerified.trim() && {
						emailVerified: claims.emailVerified.trim(),
					}),
					...(claims.image.trim() && { image: claims.image.trim() }),
				},
			},
		};
		try {
			if (editing) await update.mutateAsync(payload);
			else await register.mutateAsync(payload);
			toast.success(
				editing
					? "OIDC provider updated successfully"
					: "OIDC provider registered successfully",
			);
			setOpen(false);
			setForm(blank);
			await utils.sso.listProviders.invalidate();
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Failed to register SSO provider",
			);
		}
	};

	const callback = `${baseURL}/api/auth/sso/callback/${form.providerId.trim() || "<provider-id>"}`;

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger asChild>{children}</DialogTrigger>
			<DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[520px]">
				<DialogHeader>
					<DialogTitle>
						{editing ? "Update OIDC provider" : "Register OIDC provider"}
					</DialogTitle>
					<DialogDescription>
						Works with any OIDC-compliant identity provider. Endpoints are
						discovered from the issuer URL.
					</DialogDescription>
				</DialogHeader>

				<div className="grid gap-4">
					<div className="grid gap-1.5">
						<Label htmlFor="oidc-id">Provider ID</Label>
						<Input
							id="oidc-id"
							value={form.providerId}
							readOnly={editing}
							placeholder="okta"
							onChange={(e) => patch({ providerId: e.target.value })}
						/>
						{baseURL && (
							<p className="break-all font-mono text-xs text-muted-foreground">
								Redirect URI: {callback}
							</p>
						)}
					</div>

					<div className="grid gap-1.5">
						<Label htmlFor="oidc-issuer">Issuer URL</Label>
						<Input
							id="oidc-issuer"
							value={form.issuer}
							placeholder="https://idp.example.com"
							onChange={(e) => changeIssuer(e.target.value)}
						/>
					</div>

					<div className="grid gap-1.5">
						<Label htmlFor="oidc-domains">Email domains</Label>
						<Textarea
							id="oidc-domains"
							rows={2}
							value={form.domains}
							placeholder="example.com"
							onChange={(e) => patch({ domains: e.target.value })}
						/>
						<p className="text-xs text-muted-foreground">
							Users with these email domains are routed to this provider.
						</p>
					</div>

					<div className="grid gap-3 sm:grid-cols-2">
						<div className="grid gap-1.5">
							<Label htmlFor="oidc-client">Client ID</Label>
							<Input
								id="oidc-client"
								value={form.clientId}
								onChange={(e) => patch({ clientId: e.target.value })}
							/>
						</div>
						<div className="grid gap-1.5">
							<Label htmlFor="oidc-secret">Client secret</Label>
							<Input
								id="oidc-secret"
								type="password"
								autoComplete="off"
								value={form.clientSecret}
								onChange={(e) => patch({ clientSecret: e.target.value })}
							/>
						</div>
					</div>

					<div className="grid gap-1.5">
						<Label htmlFor="oidc-scopes">Scopes</Label>
						<Input
							id="oidc-scopes"
							value={form.scopes}
							onChange={(e) => patch({ scopes: e.target.value })}
						/>
					</div>

					<fieldset className="grid gap-3 rounded-md border p-3 sm:grid-cols-2">
						<legend className="px-1 text-sm font-medium">Claim mapping</legend>
						{(
							[
								["id", "User ID"],
								["email", "Email"],
								["name", "Name"],
								["emailVerified", "Email verified (optional)"],
								["image", "Image (optional)"],
							] as [keyof Claims, string][]
						).map(([key, label]) => (
							<div key={key} className="grid gap-1.5">
								<Label htmlFor={`claim-${key}`} className="text-xs">
									{label}
								</Label>
								<Input
									id={`claim-${key}`}
									value={form.claims[key]}
									onChange={(e) => patchClaim(key, e.target.value)}
								/>
							</div>
						))}
					</fieldset>
				</div>

				<DialogFooter>
					<Button isLoading={busy} onClick={submit}>
						{editing ? "Update provider" : "Register provider"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
