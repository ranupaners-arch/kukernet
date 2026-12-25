import { createFileRoute, redirect } from "@tanstack/react-router";
import { ShowKukerKey } from "~/components/dashboard/kukerkey/show-kukerkey";
import {
	type KukerKeySection,
	resolveKukerKeySection,
} from "~/lib/kuker-sections";

export const Route = createFileRoute("/dashboard/kukerkey")({
	validateSearch: (
		search: Record<string, unknown>,
	): { section?: KukerKeySection } => ({
		section: resolveKukerKeySection(search.section),
	}),
	beforeLoad: async ({ context }) => {
		const user = await context.trpc.user.get.fetch().catch(() => null);
		if (user?.role !== "owner") {
			throw redirect({ to: "/dashboard/home" });
		}
	},
	component: KukerKeyPage,
});

function KukerKeyPage() {
	const { section } = Route.useSearch();
	return <ShowKukerKey section={section ?? "ringkasan"} />;
}
