import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import { APP_NAME } from "~/lib/brand";
import { api } from "~/utils/api";
import { useWhitelabeling } from "~/utils/hooks/use-whitelabeling";
import Page from "./side";

const PAGES_WITHOUT_PLAN = ["/dashboard/settings/profile"];

interface Props {
	children: React.ReactNode;
	metaName?: string;
}

export const DashboardLayout = ({ children, metaName }: Props) => {
	const navigate = useNavigate();
	const pathname = useRouterState({
		select: (s) => (s.resolvedLocation ?? s.location).pathname,
	});
	const { config: whitelabeling } = useWhitelabeling();
	const appName = whitelabeling?.appName || APP_NAME;
	const { data: onboardingStatus } = api.project.onboardingStatus.useQuery();
	const shouldRedirectToOnboarding =
		pathname !== "/dashboard/home" &&
		!PAGES_WITHOUT_PLAN.includes(pathname) &&
		onboardingStatus?.shouldShowOnboarding === true;

	useEffect(() => {
		if (shouldRedirectToOnboarding) {
			navigate({ to: "/dashboard/home", replace: true });
		}
	}, [shouldRedirectToOnboarding, navigate]);

	if (shouldRedirectToOnboarding) {
		return null;
	}

	return (
		<>
			{metaName && (
				<title>
					{metaName} | {appName}
				</title>
			)}
			<Page>{children}</Page>
		</>
	);
};
