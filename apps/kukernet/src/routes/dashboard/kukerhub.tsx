import { createFileRoute, redirect } from "@tanstack/react-router";
import { ShowKukerHub } from "~/components/dashboard/kukerhub/show-kukerhub";

export const Route = createFileRoute("/dashboard/kukerhub")({
	beforeLoad: async ({ context }) => {
		const user = await context.trpc.user.get.fetch().catch(() => null);
		if (user?.role !== "owner") {
			throw redirect({ to: "/dashboard/home" });
		}
	},
	component: ShowKukerHub,
});
