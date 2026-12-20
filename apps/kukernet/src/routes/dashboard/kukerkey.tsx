import { createFileRoute, redirect } from "@tanstack/react-router";
import { ShowKukerKey } from "~/components/dashboard/kukerkey/show-kukerkey";

export const Route = createFileRoute("/dashboard/kukerkey")({
	beforeLoad: async ({ context }) => {
		const user = await context.trpc.user.get.fetch().catch(() => null);
		if (user?.role !== "owner") {
			throw redirect({ to: "/dashboard/home" });
		}
	},
	component: ShowKukerKey,
});
