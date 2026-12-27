import { APP_NAME } from "~/lib/brand";
import "~/lib/patch-dom-for-translation";
import {
	createRootRouteWithContext,
	HeadContent,
	Outlet,
	Scripts,
	useRouterState,
} from "@tanstack/react-router";
import { ThemeProvider } from "next-themes";
import { lazy, type ReactNode, Suspense, useEffect, useState } from "react";
import { ErrorPage } from "~/components/shared/error-page";
import { SensitiveActionDialog } from "~/components/shared/sensitive-action-dialog";
import { Toaster } from "~/components/ui/sonner";
import { TooltipProvider } from "~/components/ui/tooltip";
import { fetchDocumentProps } from "~/lib/api-fetch";
import type { DocumentProps } from "~/lib/endpoints";
import type { RouterContext } from "~/router";
import appCss from "../styles.css?url";

const DEFAULT_DESCRIPTION =
	"KukerNet: panel deploy dan kelola aplikasi, database, KukerKey, dan KukerHub di server sendiri.";

const NavigationProgress = () => {
	const loading = useRouterState({ select: (s) => s.status === "pending" });
	if (!loading) return null;
	return (
		<div className="fixed inset-x-0 top-0 z-[9999] h-[3px] animate-pulse bg-[hsl(var(--sidebar-ring))]" />
	);
};

const SearchCommand = lazy(() =>
	import("~/components/dashboard/search-command").then((module) => ({
		default: module.SearchCommand,
	})),
);

const LazySearchCommand = () => {
	const [requested, setRequested] = useState(false);
	useEffect(() => {
		const down = (event: KeyboardEvent) => {
			if (event.code === "KeyJ" && (event.metaKey || event.ctrlKey)) {
				event.preventDefault();
				setRequested(true);
			}
		};
		const openSearch = () => setRequested(true);
		document.addEventListener("keydown", down);
		window.addEventListener("kukernet:open-search", openSearch);
		return () => {
			document.removeEventListener("keydown", down);
			window.removeEventListener("kukernet:open-search", openSearch);
		};
	}, []);
	if (!requested) return null;
	return (
		<Suspense fallback={null}>
			<SearchCommand initialOpen />
		</Suspense>
	);
};

const Providers = ({ children }: { children: ReactNode }) => {
	return (
		<TooltipProvider>
			<ThemeProvider
				attribute="class"
				defaultTheme="system"
				enableSystem
				disableTransitionOnChange
			>
				<NavigationProgress />
				<Toaster richColors />
				<LazySearchCommand />
				<SensitiveActionDialog />
				{children}
			</ThemeProvider>
		</TooltipProvider>
	);
};

const RootDocument = ({ children }: { children: ReactNode }) => (
	<html lang="id" className="font-sans" suppressHydrationWarning>
		<head>
			<HeadContent />
		</head>
		<body className="flex h-full w-full flex-col font-sans">
			<Providers>{children}</Providers>
			<Scripts />
		</body>
	</html>
);

const documentHead = (props: DocumentProps | undefined) => {
	const title = props?.appName || APP_NAME;
	const description = props?.appDescription || DEFAULT_DESCRIPTION;
	let ogImage = props?.ogImageUrl || "/og.png";
	if (ogImage.startsWith("/") && props?.baseUrl) {
		ogImage = `${props.baseUrl}${ogImage}`;
	}
	const favicon = props?.faviconHref || "/favicon.svg";

	return {
		meta: [
			{ charSet: "utf-8" },
			{ name: "viewport", content: "width=device-width, initial-scale=1" },
			{ title },
			{ property: "og:title", content: title },
			{ property: "og:description", content: description },
			{ property: "og:image", content: ogImage },
		],
		links: [
			{ rel: "stylesheet", href: appCss },
			...(props?.faviconLightHref
				? [
						{
							rel: "icon",
							href: favicon,
							media: "(prefers-color-scheme: dark)",
						},
						{
							rel: "icon",
							href: props.faviconLightHref,
							media: "(prefers-color-scheme: light)",
						},
					]
				: [{ rel: "icon", href: favicon }]),
		],
		styles: props?.customCss
			? [{ id: "whitelabeling-styles", children: props.customCss }]
			: [],
	};
};

export const Route = createRootRouteWithContext<RouterContext>()({
	validateSearch: (
		search: Record<string, unknown>,
	): { signup?: string; subscription?: string; tier?: string } => ({
		signup: typeof search.signup === "string" ? search.signup : undefined,
		subscription:
			typeof search.subscription === "string" ? search.subscription : undefined,
		tier: search.tier === undefined ? undefined : String(search.tier),
	}),
	loader: async () => {
		try {
			return await fetchDocumentProps();
		} catch {
			return undefined;
		}
	},
	// Like _document.getInitialProps: computed on the initial document request only.
	shouldReload: false,
	head: ({ loaderData }) => documentHead(loaderData),
	shellComponent: RootDocument,
	component: Outlet,
	notFoundComponent: () => <ErrorPage statusCode={404} />,
	errorComponent: () => <ErrorPage statusCode={500} />,
});
