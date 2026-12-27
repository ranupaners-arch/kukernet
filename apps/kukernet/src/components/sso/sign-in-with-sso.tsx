"use client";

import { LogIn } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { authClient } from "~/lib/auth-client";

interface SignInWithSSOProps {
	/** Fallback shown below the SSO button (e.g. the password form). */
	children?: React.ReactNode;
	/** When true SSO is the only way in, so no fallback is rendered. */
	enforce?: boolean;
}

const emailSchema = z
	.string()
	.trim()
	.min(1, "Enter your work email")
	.email("Enter a valid email address");

export function SignInWithSSO({
	children,
	enforce = false,
}: SignInWithSSOProps) {
	const [asking, setAsking] = useState(false);
	const [email, setEmail] = useState("");
	const [busy, setBusy] = useState(false);

	const start = async (event: React.FormEvent) => {
		event.preventDefault();
		const parsed = emailSchema.safeParse(email);
		if (!parsed.success) {
			toast.error(parsed.error.issues[0]?.message ?? "Invalid email");
			return;
		}
		setBusy(true);
		try {
			const { data, error } = await authClient.signIn.sso({
				email: parsed.data,
				callbackURL: "/dashboard/home",
				errorCallbackURL: "/",
			});
			if (error) {
				toast.error(error.message ?? "Failed to sign in with SSO");
			} else if (data?.url) {
				window.location.href = data.url;
			}
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Failed to sign in with SSO",
			);
		} finally {
			setBusy(false);
		}
	};

	if (!asking) {
		return (
			<div className="mb-4 space-y-2">
				<Button
					type="button"
					variant="outline"
					className="w-full"
					onClick={() => setAsking(true)}
				>
					<LogIn className="mr-2 size-4" />
					Sign in with SSO
				</Button>
				{!enforce && children}
			</div>
		);
	}

	return (
		<form className="mb-4 space-y-2" onSubmit={start}>
			<div className="flex gap-2">
				<Input
					type="email"
					autoComplete="email"
					placeholder="you@company.com"
					value={email}
					disabled={busy}
					onChange={(e) => setEmail(e.target.value)}
				/>
				<Button type="submit" variant="outline" isLoading={busy}>
					Continue
				</Button>
			</div>
			{!enforce && (
				<button
					type="button"
					className="text-xs text-muted-foreground hover:underline"
					onClick={() => setAsking(false)}
				>
					Use email and password instead
				</button>
			)}
		</form>
	);
}
