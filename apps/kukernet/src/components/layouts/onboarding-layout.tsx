import { Link } from "@tanstack/react-router";
import type React from "react";
import { APP_NAME, REPO_URL, SUPPORT_URL } from "~/lib/brand";
import { cn } from "~/lib/utils";
import { useWhitelabelingPublic } from "~/utils/hooks/use-whitelabeling";
import { GithubIcon } from "../icons/data-tools-icons";
import { Logo } from "../shared/logo";
import { Button } from "../ui/button";

interface Props {
	children: React.ReactNode;
	/** Overrides the default quote in the left panel (desktop only). */
	leftPanel?: React.ReactNode;
}
export const OnboardingLayout = ({ children, leftPanel }: Props) => {
	const { config: whitelabeling } = useWhitelabelingPublic();
	const appName = whitelabeling?.appName || APP_NAME;
	const appDescription =
		whitelabeling?.appDescription ||
		"Deploy dan kelola aplikasi, database, KukerKey, dan KukerHub di server sendiri.";
	const logoUrl =
		whitelabeling?.loginLogoUrl || whitelabeling?.logoUrl || undefined;
	const logoLightUrl =
		whitelabeling?.loginLogoLightUrl ||
		whitelabeling?.logoLightUrl ||
		undefined;

	return (
		<div className="container relative min-h-svh flex-col items-center justify-center flex lg:max-w-none lg:grid lg:grid-cols-2 lg:px-0 w-full">
			<div className="relative hidden h-full flex-col  p-10 text-primary dark:border-r lg:flex">
				<div className="absolute inset-0 bg-muted" />
				<Link
					to="/"
					className="relative z-20 flex items-center text-lg font-medium gap-4  text-primary"
				>
					<Logo
						className="size-10"
						logoUrl={logoUrl}
						logoLightUrl={logoLightUrl}
					/>
					{appName}
				</Link>
				<div className="relative z-20 mt-auto">
					{leftPanel ?? (
						<blockquote className="space-y-2">
							<p className="text-lg text-primary">{appDescription}</p>
						</blockquote>
					)}
				</div>
			</div>
			<div className="flex min-h-svh w-full flex-col">
				<div className="flex w-full flex-1 flex-col justify-center space-y-6 max-w-lg mx-auto py-8">
					{children}
				</div>
				<div className="mx-auto flex w-full max-w-lg items-center justify-center gap-1 pb-6 text-muted-foreground sm:justify-end">
					<Button
						variant="ghost"
						size="icon"
						asChild
						aria-label="Repositori KukerNet di GitHub"
					>
						<a href={REPO_URL} aria-label="Repositori KukerNet di GitHub">
							<GithubIcon />
						</a>
					</Button>
					<Button
						variant="ghost"
						size="icon"
						asChild
						aria-label="Bantuan KukerNet"
					>
						<a href={SUPPORT_URL} aria-label="Bantuan KukerNet">
							<svg
								stroke="currentColor"
								fill="currentColor"
								strokeWidth="0"
								viewBox="0 0 24 24"
								xmlns="http://www.w3.org/2000/svg"
								className="size-5"
							>
								<path d="M10.4883 14.651L15.25 21H22.25L14.3917 10.5223L20.9308 3H18.2808L13.1643 8.88578L8.75 3H1.75L9.26086 13.0145L2.31915 21H4.96917L10.4883 14.651ZM16.25 19L5.75 5H7.75L18.25 19H16.25Z" />
							</svg>
						</a>
					</Button>
				</div>
			</div>
		</div>
	);
};
