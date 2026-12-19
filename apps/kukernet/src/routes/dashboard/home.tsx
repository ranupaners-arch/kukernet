import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ShowHome } from "~/components/dashboard/home/show-home";
import {
	clearOnboardingActive,
	isOnboardingActive,
	markOnboardingActive,
} from "~/components/dashboard/onboarding/onboarding-lock";
import { OnboardingWizard } from "~/components/dashboard/onboarding/onboarding-wizard";
import { api } from "~/utils/api";

export const Route = createFileRoute("/dashboard/home")({
	loader: async ({ context }) => {
		await Promise.all([
			context.trpc.user.get.prefetch(),
			context.trpc.project.onboardingStatus.prefetch(),
		]);
	},
	component: Home,
});

function Home() {
	const { data } = api.project.onboardingStatus.useQuery();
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

	return <ShowHome />;
}
