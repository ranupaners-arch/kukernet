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

interface RegisterSamlDialogProps {
	providerId?: string;
	children: React.ReactNode;
}

type FormState = {
	providerId: string;
	issuer: string;
	domains: string;
	entryPoint: string;
	cert: string;
	idpMetadataXml: string;
};

const blank: FormState = {
	providerId: "",
	issuer: "",
	domains: "",
	entryPoint: "",
	cert: "",
	idpMetadataXml: "",
};

const splitList = (text: string) =>
	text
		.split(/[\s,]+/)
		.map((s) => s.trim())
		.filter(Boolean);

const formSchema = z.object({
	providerId: z.string().trim().min(1, "Provider ID is required"),
	issuer: z.string().trim().url("Issuer must be a valid URL"),
	domains: z.string().refine((v) => splitList(v).length > 0, {
		message: "At least one domain is required",
	}),
	entryPoint: z.string().trim().url("IdP SSO URL must be a valid URL"),
	cert: z.string().trim().min(1, "IdP signing certificate is required"),
});

const escapeAttr = (s: string) =>
	s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/** Minimal service-provider descriptor pointing the IdP at our ACS endpoint. */
const serviceProviderXml = (origin: string, acsUrl: string) =>
	[
		'<?xml version="1.0" encoding="UTF-8"?>',
		`<md:EntityDescriptor xmlns:md="urn:oasis:names:tc:SAML:2.0:metadata" entityID="${escapeAttr(origin)}">`,
		'  <md:SPSSODescriptor protocolSupportEnumeration="urn:oasis:names:tc:SAML:2.0:protocol">',
		`    <md:AssertionConsumerService index="1" Binding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST" Location="${escapeAttr(acsUrl)}"/>`,
		"  </md:SPSSODescriptor>",
		"</md:EntityDescriptor>",
	].join("\n");

function fromStored(row: {
	providerId: string;
	issuer: string;
	domain: string;
	samlConfig: string | null;
}): FormState {
	let cfg: {
		entryPoint?: string;
		cert?: string;
		idpMetadata?: { metadata?: string };
	} = {};
	try {
		cfg = row.samlConfig ? JSON.parse(row.samlConfig) : {};
	} catch {
		// keep defaults
	}
	return {
		providerId: row.providerId,
		issuer: row.issuer,
		domains: row.domain.split(",").join("\n"),
		entryPoint: cfg.entryPoint ?? "",
		cert: cfg.cert ?? "",
		idpMetadataXml: cfg.idpMetadata?.metadata ?? "",
	};
}

export function RegisterSamlDialog({
	providerId,
	children,
}: RegisterSamlDialogProps) {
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

	const submit = async () => {
		const checked = formSchema.safeParse(form);
		if (!checked.success) {
			toast.error(checked.error.issues[0]?.message ?? "Invalid form");
			return;
		}
		const id = form.providerId.trim();
		const acsUrl = `${baseURL}/api/auth/sso/saml2/callback/${id}`;
		const idpXml = form.idpMetadataXml.trim();
		const payload = {
			providerId: id,
			issuer: form.issuer.trim(),
			domains: splitList(form.domains),
			samlConfig: {
				entryPoint: form.entryPoint.trim(),
				cert: form.cert,
				callbackUrl: acsUrl,
				audience: baseURL,
				idpMetadata: idpXml ? { metadata: idpXml } : undefined,
				spMetadata: { metadata: serviceProviderXml(baseURL, acsUrl) },
				mapping: {
					id: "nameID",
					email: "email",
					name: "displayName",
					firstName: "givenName",
					lastName: "surname",
				},
			},
		};
		try {
			if (editing) await update.mutateAsync(payload);
			else await register.mutateAsync(payload);
			toast.success(
				editing
					? "SAML provider updated successfully"
					: "SAML provider registered successfully",
			);
			setOpen(false);
			setForm(blank);
			await utils.sso.listProviders.invalidate();
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Failed to register SAML provider",
			);
		}
	};

	const acs = `${baseURL}/api/auth/sso/saml2/callback/${form.providerId.trim() || "<provider-id>"}`;

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger asChild>{children}</DialogTrigger>
			<DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[520px]">
				<DialogHeader>
					<DialogTitle>
						{editing ? "Update SAML provider" : "Register SAML provider"}
					</DialogTitle>
					<DialogDescription>
						Needs the identity provider's SSO URL and signing certificate.
					</DialogDescription>
				</DialogHeader>

				<div className="grid gap-4">
					<div className="grid gap-1.5">
						<Label htmlFor="saml-id">Provider ID</Label>
						<Input
							id="saml-id"
							value={form.providerId}
							readOnly={editing}
							placeholder="okta-saml"
							onChange={(e) => patch({ providerId: e.target.value })}
						/>
						{baseURL && (
							<p className="break-all font-mono text-xs text-muted-foreground">
								ACS URL: {acs}
							</p>
						)}
					</div>

					<div className="grid gap-1.5">
						<Label htmlFor="saml-issuer">Issuer URL</Label>
						<Input
							id="saml-issuer"
							value={form.issuer}
							placeholder="https://idp.example.com"
							onChange={(e) => patch({ issuer: e.target.value })}
						/>
					</div>

					<div className="grid gap-1.5">
						<Label htmlFor="saml-domains">Email domains</Label>
						<Textarea
							id="saml-domains"
							rows={2}
							value={form.domains}
							placeholder="example.com"
							onChange={(e) => patch({ domains: e.target.value })}
						/>
					</div>

					<div className="grid gap-1.5">
						<Label htmlFor="saml-entry">IdP SSO URL</Label>
						<Input
							id="saml-entry"
							value={form.entryPoint}
							placeholder="https://idp.example.com/sso/saml"
							onChange={(e) => patch({ entryPoint: e.target.value })}
						/>
					</div>

					<div className="grid gap-1.5">
						<Label htmlFor="saml-cert">IdP signing certificate</Label>
						<Textarea
							id="saml-cert"
							rows={4}
							className="font-mono text-xs"
							value={form.cert}
							placeholder="-----BEGIN CERTIFICATE-----"
							onChange={(e) => patch({ cert: e.target.value })}
						/>
					</div>

					<div className="grid gap-1.5">
						<Label htmlFor="saml-meta">IdP metadata XML (optional)</Label>
						<Textarea
							id="saml-meta"
							rows={3}
							className="font-mono text-xs"
							value={form.idpMetadataXml}
							onChange={(e) => patch({ idpMetadataXml: e.target.value })}
						/>
					</div>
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
