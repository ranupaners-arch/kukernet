import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { House, LayoutGrid } from "lucide-react";
import { useEffect, useState } from "react";
import { ShowHome } from "~/components/dashboard/home/show-home";
import { KukerTabs } from "~/components/dashboard/kuker-tabs";
import {
	clearOnboardingActive,
	isOnboardingActive,
	markOnboardingActive,
} from "~/components/dashboard/onboarding/onboarding-lock";
import { OnboardingWizard } from "~/components/dashboard/onboarding/onboarding-wizard";
import {
	OVERVIEW_DEFAULT_TAB,
	ShowOverview,
} from "~/components/dashboard/overview/show-overview";
import { api } from "~/utils/api";

export const Route = createFileRoute("/dashboard/home")({
	validateSearch: (
		search: Record<string, unknown>,
	): { tab?: string; subtab?: string } => ({
		tab: search.tab === "overview" ? "overview" : undefined,
		subtab: typeof search.subtab === "string" ? search.subtab : undefined,
	}),
	loader: async ({ context }) => {
		await Promise.all([
			context.trpc.user.get.prefetch(),
			context.trpc.project.onboardingStatus.prefetch(),
		]);
	},
	component: Home,
});

function Home() {
	const { tab, subtab } = Route.useSearch();
	const navigate = useNavigate({ from: Route.fullPath });
	const { data } = api.project.onboardingStatus.useQuery();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const utils = api.useUtils();
	const { mutateAsync: completeOnboarding } =
		api.project.completeOnboarding.useMutation();
	const [showWizard, setShowWizard] = useState<boolean | null>(null);

	useEffect(() => {
		if (showWizard === null && data) {
			const onboarding = isOnboardingActive() || data.shouldShowOnboarding;
			setShowWizard(onboarding);
			if (onboarding) markOnboardingActive();
		}
	}, [data, showWizard]);

	const closeWizard = async () => {
		await completeOnboarding();
		await utils.project.onboardingStatus.invalidate();
		clearOnboardingActive();
		setShowWizard(false);
	};

	if (showWizard) {
		return <OnboardingWizard onClose={closeWizard} />;
	}

	// Overview jadi tab di Home, gate-nya sama seperti menu lama.
	const canSeeOverview = !!permissions?.service.read;
	const showOverview = tab === "overview" && canSeeOverview;

	return (
		<div className="flex min-w-0 flex-col gap-4">
			{canSeeOverview && (
				<KukerTabs
					items={[
						{
							label: "Home",
							icon: House,
							to: "/dashboard/home",
							active: !showOverview,
						},
						{
							label: "Overview",
							icon: LayoutGrid,
							to: "/dashboard/home",
							search: { tab: "overview" },
							active: showOverview,
						},
					]}
				/>
			)}
			{showOverview ? (
				<ShowOverview
					tab={subtab ?? OVERVIEW_DEFAULT_TAB}
					onTabChange={(value) =>
						navigate({
							search: (prev) => ({
								...prev,
								tab: "overview",
								subtab: value === OVERVIEW_DEFAULT_TAB ? undefined : value,
							}),
							replace: true,
						})
					}
				/>
			) : (
				<ShowHome />
			)}
		</div>
	);
}
