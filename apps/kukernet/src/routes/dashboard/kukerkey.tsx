import { createFileRoute, redirect } from "@tanstack/react-router";
import { ShowKukerKey } from "~/components/dashboard/kukerkey/show-kukerkey";
import { isKukerKeySection, type KukerKeySection } from "~/lib/kuker-sections";

export const Route = createFileRoute("/dashboard/kukerkey")({
	validateSearch: (
		search: Record<string, unknown>,
	): { section?: KukerKeySection } => ({
		section: isKukerKeySection(search.section) ? search.section : undefined,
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
