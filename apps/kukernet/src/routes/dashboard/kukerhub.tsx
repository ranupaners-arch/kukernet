import { createFileRoute, redirect } from "@tanstack/react-router";
import { ShowKukerHub } from "~/components/dashboard/kukerhub/show-kukerhub";
import { isKukerHubSection, type KukerHubSection } from "~/lib/kuker-sections";

export const Route = createFileRoute("/dashboard/kukerhub")({
	validateSearch: (
		search: Record<string, unknown>,
	): { section?: KukerHubSection } => ({
		section: isKukerHubSection(search.section) ? search.section : undefined,
	}),
	beforeLoad: async ({ context }) => {
		const user = await context.trpc.user.get.fetch().catch(() => null);
		if (user?.role !== "owner") {
			throw redirect({ to: "/dashboard/home" });
		}
	},
	component: KukerHubPage,
});

function KukerHubPage() {
	const { section } = Route.useSearch();
	return <ShowKukerHub section={section ?? "ringkasan"} />;
}
