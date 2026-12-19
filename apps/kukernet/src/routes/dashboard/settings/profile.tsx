import { createFileRoute } from "@tanstack/react-router";
import { ShowApiKeys } from "~/components/dashboard/settings/api/show-api-keys";
import { TransferOwnership } from "~/components/dashboard/settings/ownership/transfer-ownership";
import { ProfileForm } from "~/components/dashboard/settings/profile/profile-form";
import { pageTitle } from "~/lib/head";
import { api } from "~/utils/api";

export const Route = createFileRoute("/dashboard/settings/profile")({
	loader: async ({ context }) => {
		await Promise.all([context.trpc.user.get.prefetch()]);
	},
	head: ({ matches }) => pageTitle(matches, "Profile"),
	component: Page,
});

function Page() {
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { data: user } = api.user.get.useQuery();

	return (
		<div className="w-full">
			<div className="h-full rounded-xl max-w-5xl mx-auto flex flex-col gap-4">
				<ProfileForm />
				{user?.isInstanceOwner && <TransferOwnership />}
				{permissions?.api.read && <ShowApiKeys />}
			</div>
		</div>
	);
}
