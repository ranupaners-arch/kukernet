import type { z } from "zod";
import type { whitelabelingConfigSchema } from "../db/schema/web-server-settings";
import {
	getWebServerSettings,
	updateWebServerSettings,
} from "./web-server-settings";

export type BrandingConfig = z.infer<typeof whitelabelingConfigSchema>;

/** Branding fields that are safe to expose before sign-in. */
const PUBLIC_KEYS = [
	"appName",
	"appDescription",
	"logoUrl",
	"loginLogoUrl",
	"faviconUrl",
	"customCss",
	"ogImageUrl",
	"errorPageTitle",
	"errorPageDescription",
	"footerText",
	"passwordResetGuide",
	"supportEmail",
	"logoLightUrl",
	"loginLogoLightUrl",
	"faviconLightUrl",
	"dualModeBranding",
] as const satisfies readonly (keyof BrandingConfig)[];

export type PublicWhitelabelingConfig = Pick<
	BrandingConfig,
	(typeof PUBLIC_KEYS)[number]
>;

/** A config with every branding field unset, i.e. the built-in KukerNet look. */
export const emptyBrandingConfig = (): BrandingConfig => ({
	appName: null,
	appDescription: null,
	logoUrl: null,
	faviconUrl: null,
	customCss: null,
	loginLogoUrl: null,
	supportUrl: null,
	docsUrl: null,
	errorPageTitle: null,
	errorPageDescription: null,
	footerText: null,
	ogImageUrl: null,
	passwordResetGuide: null,
	supportEmail: null,
	logoLightUrl: null,
	loginLogoLightUrl: null,
	faviconLightUrl: null,
	dualModeBranding: false,
});

export const getBrandingConfig = async (): Promise<BrandingConfig | null> =>
	(await getWebServerSettings())?.whitelabelingConfig ?? null;

export const saveBrandingConfig = (config: BrandingConfig) =>
	updateWebServerSettings({ whitelabelingConfig: config });

export const getPublicWhitelabelingConfig =
	async (): Promise<PublicWhitelabelingConfig | null> => {
		const config = await getBrandingConfig();
		if (!config) {
			return null;
		}
		return Object.fromEntries(
			PUBLIC_KEYS.map((key) => [key, config[key]]),
		) as PublicWhitelabelingConfig;
	};
