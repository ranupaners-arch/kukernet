import { createFileRoute, redirect } from "@tanstack/react-router";
import { ShowKukerKey } from "~/components/dashboard/kukerkey/show-kukerkey";
import {
	isKukerKeyMarketingTab,
	isKukerKeyPengaturanTab,
	type KukerKeySection,
	resolveKukerKeySection,
} from "~/lib/kuker-sections";

export const Route = createFileRoute("/dashboard/kukerkey")({
	validateSearch: (
		search: Record<string, unknown>,
	): { section?: KukerKeySection; tab?: string } => {
		const section = resolveKukerKeySection(search.section);
		// Tab hanya bermakna di Marketing (kupon/pengumuman/afiliasi)
		// dan Pengaturan (umum/payment). Slug lama tanpa tab jatuh ke
		// tab pertamanya, bukan error.
		const tab =
			section === "marketing"
				? isKukerKeyMarketingTab(search.tab)
					? search.tab
					: "kupon"
				: section === "pengaturan-sistem"
					? isKukerKeyPengaturanTab(search.tab)
						? search.tab
						: "umum"
					: undefined;
		return { section, tab };
	},
	beforeLoad: async ({ context }) => {
		const user = await context.trpc.user.get.fetch().catch(() => null);
		if (user?.role !== "owner") {
			throw redirect({ to: "/dashboard/home" });
		}
	},
	component: KukerKeyPage,
});

function KukerKeyPage() {
	const { section, tab } = Route.useSearch();
	return <ShowKukerKey section={section ?? "ringkasan"} tab={tab} />;
}
