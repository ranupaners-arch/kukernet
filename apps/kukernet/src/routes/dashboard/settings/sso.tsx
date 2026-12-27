import { createFileRoute, redirect } from "@tanstack/react-router";
import { ToggleEnforceSSO } from "~/components/dashboard/settings/servers/actions/toggle-enforce-sso";
import { ToggleRemoteServersOnly } from "~/components/dashboard/settings/servers/actions/toggle-remote-servers-only";
import { ForwardAuthServers } from "~/components/sso/forward-auth-servers";
import { SSOSettings } from "~/components/sso/sso-settings";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "~/components/ui/card";
import { pageTitle } from "~/lib/head";

export const Route = createFileRoute("/dashboard/settings/sso")({
	beforeLoad: async ({ context }) => {
		const user = await context.trpc.user.get.fetch().catch(() => null);
		if ((user?.role ?? "member") === "member") {
			throw redirect({ to: "/dashboard/settings/profile" });
		}
	},
	head: ({ matches }) => pageTitle(matches, "SSO"),
	component: Page,
});

function Page() {
	return (
		<div className="w-full">
			<div className="h-full rounded-xl max-w-5xl mx-auto flex flex-col gap-4">
				<Card className="h-full bg-sidebar p-1.5 sm:p-2.5 rounded-xl mx-auto w-full">
					<div className="rounded-xl bg-background shadow-md">
						<SSOSettings />
					</div>
				</Card>
				<Card className="h-full bg-sidebar p-1.5 sm:p-2.5 rounded-xl mx-auto w-full">
					<div className="rounded-xl bg-background shadow-md">
						<ForwardAuthServers />
					</div>
				</Card>
				<Card className="h-full bg-sidebar p-1.5 sm:p-2.5 rounded-xl mx-auto w-full">
					<div className="rounded-xl bg-background shadow-md">
						<CardHeader>
							<CardTitle as="h1" className="text-xl">
								Self-hosted Restrictions
							</CardTitle>
							<CardDescription>
								Control deployment targets and authentication behavior.
							</CardDescription>
						</CardHeader>
						<CardContent className="flex flex-col gap-4">
							<ToggleRemoteServersOnly />
							<ToggleEnforceSSO />
						</CardContent>
					</div>
				</Card>
			</div>
		</div>
	);
}
