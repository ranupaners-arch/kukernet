import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import {
	OVERVIEW_DEFAULT_TAB,
	ShowOverview,
} from "~/components/dashboard/overview/show-overview";

// Route lama tetap hidup; di sidebar Overview sekarang tab di Home.
export const Route = createFileRoute("/dashboard/overview")({
	validateSearch: (
		search: Record<string, unknown>,
	): { tab?: string; subtab?: string } => ({
		tab: typeof search.tab === "string" ? search.tab : undefined,
		subtab: typeof search.subtab === "string" ? search.subtab : undefined,
	}),
	beforeLoad: async ({ context }) => {
		const permissions = await context.trpc.user.getPermissions
			.fetch()
			.catch(() => null);
		if (permissions && !permissions.service.read) {
			throw redirect({ to: "/" });
		}
	},
	component: Overview,
});

function Overview() {
	const { tab: queryTab = OVERVIEW_DEFAULT_TAB } = Route.useSearch();
	const navigate = useNavigate({ from: Route.fullPath });

	const setTab = (value: string) => {
		navigate({
			search: ({ tab: _current, subtab: _subtab, ...prev }) =>
				value === OVERVIEW_DEFAULT_TAB ? prev : { ...prev, tab: value },
			replace: true,
		});
	};

	return <ShowOverview tab={queryTab} onTabChange={setTab} />;
}
