import { join } from "node:path";
import { fs, vol } from "memfs";

vi.mock("node:fs", () => ({
	...fs,
	default: fs,
}));

import type { FileConfig } from "@kukernet/server";
import {
	createDefaultServerTraefikConfig,
	loadOrCreateConfig,
	updateServerTraefik,
} from "@kukernet/server";
import { paths } from "@kukernet/server/constants";
import type { webServerSettings } from "@kukernet/server/db/schema";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { stringify } from "yaml";

type WebServerSettings = typeof webServerSettings.$inferSelect;

const baseSettings: WebServerSettings = {
	id: "",
	https: false,
	certificateType: "none",
	host: null,
	serverIp: null,
	letsEncryptEmail: null,
	sshPrivateKey: null,
	enableDockerCleanup: false,
	telemetryProviderIds: [],
	vectorAgentOrganizationId: null,
	s3EnvAuthOrganizationId: null,
	instanceOwnerId: null,
	pendingOwnerId: null,
	pendingOwnerExpiresAt: null,
	buildsConcurrency: 1,
	logCleanupCron: null,
	agentConfig: {
		url: "",
		token: "",
		interval: 60,
		headers: "",
		retentionDays: 30,
		thresholds: { cpu: 0, memory: 0 },
	},
	whitelabelingConfig: {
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
		ogImageUrl: null,
		footerText: null,
		passwordResetGuide: null,
		supportEmail: null,
		logoLightUrl: null,
		loginLogoLightUrl: null,
		faviconLightUrl: null,
		dualModeBranding: false,
	},
	cleanupCacheApplications: false,
	cleanupCacheOnCompose: false,
	cleanupCacheOnPreviews: false,
	remoteServersOnly: false,
	enforceSSO: false,
	createdAt: null,
	updatedAt: new Date(),
};

beforeEach(() => {
	vol.reset();
	createDefaultServerTraefikConfig();
});

test("Should read the configuration file", () => {
	const config: FileConfig = loadOrCreateConfig("kukernet");
	expect(config.http?.routers?.["kukernet-router-app"]?.service).toBe(
		"kukernet-service-app",
	);
});

test("Should apply redirect-to-https", () => {
	updateServerTraefik(
		{
			...baseSettings,
			https: true,
			certificateType: "letsencrypt",
		},
		"example.com",
	);

	const config: FileConfig = loadOrCreateConfig("kukernet");

	expect(config.http?.routers?.["kukernet-router-app"]?.middlewares).toContain(
		"redirect-to-https",
	);
});

test("Should change only host when no certificate", () => {
	updateServerTraefik(baseSettings, "example.com");

	const config: FileConfig = loadOrCreateConfig("kukernet");

	expect(config.http?.routers?.["kukernet-router-app-secure"]).toBeUndefined();
});

test("Should not touch config without host", () => {
	const originalConfig: FileConfig = loadOrCreateConfig("kukernet");

	updateServerTraefik(baseSettings, null);

	const config: FileConfig = loadOrCreateConfig("kukernet");

	expect(originalConfig).toEqual(config);
});

test("Should remove websecure if https rollback to http", () => {
	updateServerTraefik(
		{ ...baseSettings, certificateType: "letsencrypt" },
		"example.com",
	);

	updateServerTraefik(
		{ ...baseSettings, certificateType: "none" },
		"example.com",
	);

	const config: FileConfig = loadOrCreateConfig("kukernet");

	expect(config.http?.routers?.["kukernet-router-app-secure"]).toBeUndefined();
	expect(
		config.http?.routers?.["kukernet-router-app"]?.middlewares,
	).not.toContain("redirect-to-https");
});

describe("default kukernet.docker.localhost router (#5036)", () => {
	// paths() depends on NODE_ENV.
	const dynamicPath = () => paths().DYNAMIC_TRAEFIK_PATH;
	const configPath = () => join(dynamicPath(), "kukernet.yml");
	const defaultRouter = {
		rule: "Host(`kukernet.docker.localhost`) && PathPrefix(`/`)",
		service: "kukernet-service-app",
		entryPoints: ["web"],
	};
	const service = {
		loadBalancer: {
			servers: [{ url: "http://kukernet:3000" }],
			passHostHeader: true,
		},
	};
	const writeExisting = (routers: Record<string, unknown>) => {
		vol.reset();
		vol.mkdirSync(dynamicPath(), { recursive: true });
		vol.writeFileSync(
			configPath(),
			stringify({
				http: { routers, services: { "kukernet-service-app": service } },
			}),
		);
	};

	beforeEach(() => {
		vi.stubEnv("NODE_ENV", "production");
	});
	afterEach(() => {
		vi.unstubAllEnvs();
	});

	test("New install has no router but keeps the service", () => {
		vol.reset();
		createDefaultServerTraefikConfig();

		const config: FileConfig = loadOrCreateConfig("kukernet");
		expect(config.http?.routers).toBeUndefined();
		expect(vol.readFileSync(configPath(), "utf8")).not.toContain("routers");
		expect(config.http?.services?.["kukernet-service-app"]).toEqual(service);
	});

	test("Setting a panel domain on a new install creates the router", () => {
		vol.reset();
		createDefaultServerTraefikConfig();
		updateServerTraefik(baseSettings, "example.com");

		const config: FileConfig = loadOrCreateConfig("kukernet");
		expect(config.http?.routers?.["kukernet-router-app"]).toMatchObject({
			rule: "Host(`example.com`)",
			service: "kukernet-service-app",
			entryPoints: ["web"],
		});
	});

	test("Removes the untouched default router from an existing install", () => {
		writeExisting({ "kukernet-router-app": defaultRouter });
		createDefaultServerTraefikConfig();

		const config: FileConfig = loadOrCreateConfig("kukernet");
		expect(config.http?.routers).toBeUndefined();
		expect(vol.readFileSync(configPath(), "utf8")).not.toContain("routers");
		expect(config.http?.services?.["kukernet-service-app"]).toEqual(service);
	});

	test("Repairs an existing empty routers map", () => {
		writeExisting({});
		createDefaultServerTraefikConfig();

		const config: FileConfig = loadOrCreateConfig("kukernet");
		expect(config.http?.routers).toBeUndefined();
		expect(vol.readFileSync(configPath(), "utf8")).not.toContain("routers");
		expect(config.http?.services?.["kukernet-service-app"]).toEqual(service);
	});

	test("Keeps other routers when removing the default one", () => {
		const other = { ...defaultRouter, rule: "Host(`other.example.com`)" };
		writeExisting({ "kukernet-router-app": defaultRouter, other });
		createDefaultServerTraefikConfig();

		const config: FileConfig = loadOrCreateConfig("kukernet");
		expect(config.http?.routers).toEqual({ other });
	});

	test.each([
		{ removed: "an empty routers map", routers: {} },
		{
			removed: "the default router",
			routers: { "kukernet-router-app": defaultRouter },
		},
	])(
		"Drops an http section left empty after removing $removed",
		({ routers }) => {
			vol.reset();
			vol.mkdirSync(dynamicPath(), { recursive: true });
			vol.writeFileSync(configPath(), stringify({ http: { routers } }));

			createDefaultServerTraefikConfig();

			expect(vol.readFileSync(configPath(), "utf8")).not.toContain("http");
			expect(loadOrCreateConfig("kukernet")).toEqual({});
		},
	);

	test("Keeps a router with a panel domain", () => {
		const domainRouter = { ...defaultRouter, rule: "Host(`example.com`)" };
		writeExisting({ "kukernet-router-app": domainRouter });
		createDefaultServerTraefikConfig();

		const config: FileConfig = loadOrCreateConfig("kukernet");
		expect(config.http?.routers?.["kukernet-router-app"]).toEqual(domainRouter);
	});

	test("Keeps a default router the user edited", () => {
		const edited = { ...defaultRouter, middlewares: ["basic-auth"] };
		writeExisting({ "kukernet-router-app": edited });
		createDefaultServerTraefikConfig();

		const config: FileConfig = loadOrCreateConfig("kukernet");
		expect(config.http?.routers?.["kukernet-router-app"]).toEqual(edited);
	});

	test("Leaves malformed YAML untouched without throwing", () => {
		vol.reset();
		vol.mkdirSync(dynamicPath(), { recursive: true });
		vol.writeFileSync(configPath(), "http: [unclosed");

		expect(() => createDefaultServerTraefikConfig()).not.toThrow();
		expect(vol.readFileSync(configPath(), "utf8")).toBe("http: [unclosed");
	});

	test("Leaves the default router alone outside production", () => {
		vi.stubEnv("NODE_ENV", "development");
		writeExisting({ "kukernet-router-app": defaultRouter });
		createDefaultServerTraefikConfig();

		const config: FileConfig = loadOrCreateConfig("kukernet");
		expect(config.http?.routers?.["kukernet-router-app"]).toEqual(
			defaultRouter,
		);
	});
});
