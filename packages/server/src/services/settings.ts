import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
	execAsync,
	execAsyncRemote,
} from "@kukernet/server/utils/process/execAsync";
import { and, eq } from "drizzle-orm";

import semver from "semver";
import { docker } from "../constants";
import { db } from "../db";
import { compose } from "../db/schema";
import {
	ensureTraefikImage,
	initializeStandaloneTraefik,
	initializeTraefikService,
	TRAEFIK_VERSION,
	type TraefikOptions,
} from "../setup/traefik-setup";
export interface IUpdateData {
	latestVersion: string | null;
	updateAvailable: boolean;
	/** False when no APP_IMAGE is configured, so in-panel updates are off. */
	updatesEnabled: boolean;
}

export const DEFAULT_UPDATE_DATA: IUpdateData = {
	latestVersion: null,
	updateAvailable: false,
	updatesEnabled: true,
};

const UPDATES_DISABLED_DATA: IUpdateData = {
	latestVersion: null,
	updateAvailable: false,
	updatesEnabled: false,
};

// Image references end up in shell commands, so only plain registry/repo names pass.
const IMAGE_REPOSITORY_PATTERN =
	/^[a-z0-9]+(?:[._-][a-z0-9]+)*(?::[0-9]+)?(?:\/[a-z0-9]+(?:[._-][a-z0-9]+)*)+$/;

/**
 * Image repository of this app without a tag, from `APP_IMAGE`
 * (e.g. `kukernet/kukernet`). Returns null when unset or invalid, which
 * turns in-panel updates off and makes reloads keep the running image.
 */
export const getAppImage = (): string | null => {
	const value = process.env.APP_IMAGE?.trim();
	if (!value) {
		return null;
	}
	if (!IMAGE_REPOSITORY_PATTERN.test(value)) {
		console.error(
			`Ignoring APP_IMAGE="${value}": expected a repository like "namespace/name" without a tag.`,
		);
		return null;
	}
	return value;
};

interface RegistryImage {
	/** Host used in `docker login` and in the docker config `auths` key. */
	loginHost: string;
	/** Host serving the Registry v2 API. */
	apiHost: string;
	repository: string;
}

/** Splits an image repository into its registry host and repository path. */
const parseRegistryImage = (image: string): RegistryImage => {
	const parts = image.split("/");
	const first = parts[0] ?? "";
	const hasRegistryHost =
		parts.length > 1 &&
		(first.includes(".") || first.includes(":") || first === "localhost");
	const host = hasRegistryHost ? (parts.shift() as string) : "docker.io";
	const isDockerHub = host === "docker.io" || host === "index.docker.io";
	const repository =
		isDockerHub && parts.length === 1 ? `library/${parts[0]}` : parts.join("/");
	return {
		loginHost: isDockerHub ? "https://index.docker.io/v1/" : host,
		apiHost: isDockerHub ? "registry-1.docker.io" : host,
		repository,
	};
};

/**
 * Registry credentials for private images: `APP_IMAGE_REGISTRY_USERNAME` and
 * `APP_IMAGE_REGISTRY_TOKEN` (or `_TOKEN_FILE`), else the `docker login`
 * entry in the docker config of this container.
 */
const getRegistryBasicAuth = (loginHost: string): string | null => {
	const username = process.env.APP_IMAGE_REGISTRY_USERNAME?.trim();
	let token = process.env.APP_IMAGE_REGISTRY_TOKEN?.trim();
	const tokenFile = process.env.APP_IMAGE_REGISTRY_TOKEN_FILE?.trim();
	if (!token && tokenFile) {
		try {
			token = readFileSync(tokenFile, "utf8").trim();
		} catch {
			console.error(`Cannot read APP_IMAGE_REGISTRY_TOKEN_FILE=${tokenFile}`);
		}
	}
	if (username && token) {
		return Buffer.from(`${username}:${token}`).toString("base64");
	}
	try {
		const configDir =
			process.env.DOCKER_CONFIG || join(process.env.HOME || "/root", ".docker");
		const config = JSON.parse(
			readFileSync(join(configDir, "config.json"), "utf8"),
		) as { auths?: Record<string, { auth?: string }> };
		return config.auths?.[loginHost]?.auth ?? null;
	} catch {
		return null;
	}
};

const MANIFEST_ACCEPT = [
	"application/vnd.oci.image.index.v1+json",
	"application/vnd.docker.distribution.manifest.list.v2+json",
	"application/vnd.oci.image.manifest.v1+json",
	"application/vnd.docker.distribution.manifest.v2+json",
].join(", ");

/** Minimal Registry v2 client with the bearer-token flow used by ghcr.io and Docker Hub. */
const createRegistryClient = (image: RegistryImage) => {
	const basicAuth = getRegistryBasicAuth(image.loginHost);
	let bearer: string | null = null;

	const fetchToken = async (challenge: string) => {
		const params = Object.fromEntries(
			[...challenge.matchAll(/(\w+)="([^"]*)"/g)].map((m) => [m[1], m[2]]),
		);
		if (!params.realm) {
			return null;
		}
		const url = new URL(params.realm);
		if (params.service) url.searchParams.set("service", params.service);
		url.searchParams.set(
			"scope",
			params.scope ?? `repository:${image.repository}:pull`,
		);
		const response = await fetch(url, {
			headers: basicAuth ? { Authorization: `Basic ${basicAuth}` } : {},
		});
		if (!response.ok) {
			return null;
		}
		const data = (await response.json()) as {
			token?: string;
			access_token?: string;
		};
		return data.token ?? data.access_token ?? null;
	};

	const request = async (path: string, init: RequestInit = {}) => {
		const url = path.startsWith("http")
			? path
			: `https://${image.apiHost}${path}`;
		const send = () =>
			fetch(url, {
				...init,
				headers: {
					...(init.headers as Record<string, string>),
					...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
				},
			});
		let response = await send();
		const challenge = response.headers.get("www-authenticate");
		if (response.status === 401 && challenge?.startsWith("Bearer")) {
			bearer = await fetchToken(challenge);
			if (bearer) {
				response = await send();
			}
		}
		return response;
	};

	return {
		listTags: async (): Promise<string[]> => {
			const tags: string[] = [];
			let path: string | null = `/v2/${image.repository}/tags/list?n=1000`;
			while (path) {
				const response = await request(path);
				if (!response.ok) {
					throw new Error(
						`Registry ${image.apiHost} answered ${response.status} for ${image.repository} tags`,
					);
				}
				const data = (await response.json()) as { tags?: string[] | null };
				tags.push(...(data.tags ?? []));
				const next = response.headers
					.get("link")
					?.match(/<([^>]+)>;\s*rel="next"/)?.[1];
				path = next
					? new URL(next, `https://${image.apiHost}`).toString()
					: null;
			}
			return tags;
		},
		getDigest: async (tag: string): Promise<string | null> => {
			const response = await request(
				`/v2/${image.repository}/manifests/${tag}`,
				{ method: "HEAD", headers: { Accept: MANIFEST_ACCEPT } },
			);
			return response.ok ? response.headers.get("docker-content-digest") : null;
		},
	};
};

/** Returns current KukerNet docker image tag or `latest` by default. */
export const getKukernetImageTag = () => {
	return process.env.RELEASE_TAG || "latest";
};

/** Returns KukerNet docker service image digest */
export const getServiceImageDigest = async () => {
	const { stdout } = await execAsync(
		"docker service inspect kukernet --format '{{.Spec.TaskTemplate.ContainerSpec.Image}}'",
	);

	const currentDigest = stdout.trim().split("@")[1];

	if (!currentDigest) {
		throw new Error("Could not get current service image digest");
	}

	return currentDigest;
};

/** Returns latest version number and information whether server update is available, read from the image registry (Registry v2 API: ghcr.io, Docker Hub, or self-hosted). */
export const getUpdateData = async (
	currentVersion: string,
): Promise<IUpdateData> => {
	const appImage = getAppImage();
	if (!appImage) {
		return UPDATES_DISABLED_DATA;
	}

	try {
		const registry = createRegistryClient(parseRegistryImage(appImage));
		const currentImageTag = getKukernetImageTag();

		// Special handling for canary and feature branches
		// For development versions (canary/feature), don't perform update checks
		// These are unstable versions that change frequently, and users on these
		// branches are expected to manually manage updates
		if (currentImageTag === "canary" || currentImageTag === "feature") {
			const currentDigest = await getServiceImageDigest();
			const latestDigest = await registry.getDigest(currentImageTag);
			if (!latestDigest) {
				return DEFAULT_UPDATE_DATA;
			}
			return {
				latestVersion: currentImageTag,
				updateAvailable: currentDigest !== latestDigest,
				updatesEnabled: true,
			};
		}

		// For stable versions, the highest released vX.Y.Z tag is the latest version
		const latestVersion = (await registry.listTags())
			.filter((tag) => /^v\d+\.\d+\.\d+$/.test(tag))
			.sort((a, b) => semver.rcompare(a, b))[0];

		if (!latestVersion) {
			return DEFAULT_UPDATE_DATA;
		}

		// Use semver to compare versions for stable releases
		const cleanedCurrent = semver.clean(currentVersion);
		const cleanedLatest = semver.clean(latestVersion);

		if (!cleanedCurrent || !cleanedLatest) {
			return DEFAULT_UPDATE_DATA;
		}

		// Check if the latest version is greater than the current version
		const updateAvailable = semver.gt(cleanedLatest, cleanedCurrent);

		return {
			latestVersion,
			updateAvailable,
			updatesEnabled: true,
		};
	} catch (error) {
		console.error("Error fetching update data:", error);
		return DEFAULT_UPDATE_DATA;
	}
};

interface TreeDataItem {
	id: string;
	name: string;
	type: "file" | "directory";
	children?: TreeDataItem[];
}

export const readDirectory = async (
	dirPath: string,
	serverId?: string,
): Promise<TreeDataItem[]> => {
	if (serverId) {
		const { stdout } = await execAsyncRemote(
			serverId,
			`
process_items() {
    local parent_dir="$1"
    local __resultvar=$2

    local items_json=""
    local first=true
    for item in "$parent_dir"/*; do
        [ -e "$item" ] || continue
        process_item "$item" item_json
        if [ "$first" = true ]; then
            first=false
            items_json="$item_json"
        else
            items_json="$items_json,$item_json"
        fi
    done

    eval $__resultvar="'[$items_json]'"
}

process_item() {
    local item_path="$1"
    local __resultvar=$2

    local item_name=$(basename "$item_path")
    local escaped_name=$(echo "$item_name" | sed 's/"/\\"/g')
    local escaped_path=$(echo "$item_path" | sed 's/"/\\"/g')

    if [ -d "$item_path" ]; then
        # Is directory
        process_items "$item_path" children_json
        local json='{"id":"'"$escaped_path"'","name":"'"$escaped_name"'","type":"directory","children":'"$children_json"'}'
    else
        # Is file
        local json='{"id":"'"$escaped_path"'","name":"'"$escaped_name"'","type":"file"}'
    fi

    eval $__resultvar="'$json'"
}

root_dir=${dirPath}

process_items "$root_dir" json_output

echo "$json_output"
			`,
		);
		const result = JSON.parse(stdout);
		return result;
	}

	const stack = [dirPath];
	const result: TreeDataItem[] = [];
	const parentMap: Record<string, TreeDataItem[]> = {};

	while (stack.length > 0) {
		const currentPath = stack.pop();
		if (!currentPath) continue;

		const items = readdirSync(currentPath, { withFileTypes: true });
		const currentDirectoryResult: TreeDataItem[] = [];

		for (const item of items) {
			const fullPath = join(currentPath, item.name);
			if (item.isDirectory()) {
				stack.push(fullPath);
				const directoryItem: TreeDataItem = {
					id: fullPath,
					name: item.name,
					type: "directory",
					children: [],
				};
				currentDirectoryResult.push(directoryItem);
				parentMap[fullPath] = directoryItem.children as TreeDataItem[];
			} else {
				const fileItem: TreeDataItem = {
					id: fullPath,
					name: item.name,
					type: "file",
				};
				currentDirectoryResult.push(fileItem);
			}
		}

		if (parentMap[currentPath]) {
			parentMap[currentPath].push(...currentDirectoryResult);
		} else {
			result.push(...currentDirectoryResult);
		}
	}
	return result;
};

export const getDockerResourceType = async (
	resourceName: string,
	serverId?: string,
) => {
	try {
		let result = "";
		const command = `
RESOURCE_NAME="${resourceName}"
if docker service inspect "$RESOURCE_NAME" >/dev/null 2>&1; then
	echo "service"
elif docker inspect "$RESOURCE_NAME" >/dev/null 2>&1; then
	echo "standalone"
else
	echo "unknown"
fi`;

		if (serverId) {
			const { stdout } = await execAsyncRemote(serverId, command);
			result = stdout.trim();
		} else {
			const { stdout } = await execAsync(command);
			result = stdout.trim();
		}
		if (result === "service") {
			return "service";
		}
		if (result === "standalone") {
			return "standalone";
		}
		return "unknown";
	} catch (error) {
		console.error(error);
		return "unknown";
	}
};

export const reloadDockerResource = async (
	resourceName: string,
	serverId?: string,
	version?: string,
) => {
	const resourceType = await getDockerResourceType(resourceName, serverId);
	let command = "";
	if (resourceType === "service") {
		const appImage = resourceName === "kukernet" ? getAppImage() : null;
		if (appImage) {
			const currentImageTag = getKukernetImageTag();
			let imageTag = version;
			if (currentImageTag === "canary" || currentImageTag === "feature") {
				imageTag = currentImageTag;
			}

			command = `docker service update --force --with-registry-auth --image ${appImage}:${imageTag} ${resourceName}`;
		} else {
			command = `docker service update --force ${resourceName}`;
		}
	} else if (resourceType === "standalone") {
		command = `docker restart ${resourceName}`;
	} else {
		throw new Error("Resource type not found");
	}
	if (serverId) {
		await execAsyncRemote(serverId, command);
	} else {
		await execAsync(command);
	}
};

export const readEnvironmentVariables = async (
	resourceName: string,
	serverId?: string,
) => (await readEnvironmentVariableList(resourceName, serverId)).join("\n");

export const readEnvironmentVariableList = async (
	resourceName: string,
	serverId?: string,
): Promise<string[]> => {
	const resourceType = await getDockerResourceType(resourceName, serverId);
	let command = "";
	if (resourceType === "service") {
		command = `docker service inspect ${resourceName} --format '{{json .Spec.TaskTemplate.ContainerSpec.Env}}'`;
	} else if (resourceType === "standalone") {
		command = `docker container inspect ${resourceName} --format '{{json .Config.Env}}'`;
	}
	let result = "";
	if (serverId) {
		const { stdout } = await execAsyncRemote(serverId, command);
		result = stdout.trim();
	} else {
		const { stdout } = await execAsync(command);
		result = stdout.trim();
	}
	if (result === "null") {
		return [];
	}
	return JSON.parse(result) ?? [];
};

export const readPorts = async (
	resourceName: string,
	serverId?: string,
): Promise<
	{ targetPort: number; publishedPort: number; protocol?: string }[]
> => {
	const resourceType = await getDockerResourceType(resourceName, serverId);
	let command = "";
	if (resourceType === "service") {
		command = `docker service inspect ${resourceName} --format '{{json .Spec.EndpointSpec.Ports}}'`;
	} else if (resourceType === "standalone") {
		command = `docker container inspect ${resourceName} --format '{{json .NetworkSettings.Ports}}'`;
	} else {
		throw new Error("Resource type not found");
	}
	let result = "";
	if (serverId) {
		const { stdout } = await execAsyncRemote(serverId, command);
		result = stdout.trim();
	} else {
		const { stdout } = await execAsync(command);
		result = stdout.trim();
	}

	if (result === "null") {
		return [];
	}

	const parsedResult = JSON.parse(result);

	if (resourceType === "service") {
		return parsedResult
			.map((port: any) => ({
				targetPort: port.TargetPort,
				publishedPort: port.PublishedPort,
				protocol: port.Protocol,
			}))
			.filter((port: any) => port.targetPort !== 80 && port.targetPort !== 443);
	}
	const ports: {
		targetPort: number;
		publishedPort: number;
		protocol?: string;
	}[] = [];
	const seenPorts = new Set<string>();
	for (const key in parsedResult) {
		if (Object.hasOwn(parsedResult, key)) {
			const containerPortMappings = parsedResult[key];
			const protocol = key.split("/")[1];
			const targetPort = Number.parseInt(key.split("/")[0] ?? "0", 10);

			// Take only the first mapping to avoid duplicates (IPv4 and IPv6)
			const firstMapping = containerPortMappings[0];
			if (firstMapping) {
				const publishedPort = Number.parseInt(firstMapping.HostPort, 10);
				const portKey = `${targetPort}-${publishedPort}-${protocol}`;
				if (!seenPorts.has(portKey)) {
					seenPorts.add(portKey);
					ports.push({
						targetPort: targetPort,
						publishedPort: publishedPort,
						protocol: protocol,
					});
				}
			}
		}
	}
	return ports.filter(
		(port: any) => port.targetPort !== 80 && port.targetPort !== 443,
	);
};

export const KUKERNET_PANEL_PORT = 3000;

export const PANEL_PORT_RECOVERY_COMMAND = `docker service update --publish-add published=${KUKERNET_PANEL_PORT},target=${KUKERNET_PANEL_PORT},mode=host kukernet`;

export const isPanelPortPublished = async () => {
	const ports = await readPorts("kukernet");
	return ports.some((port) => port.targetPort === KUKERNET_PANEL_PORT);
};

export const isRequestFromPanelHost = (
	requestHost: string | undefined,
	panelHost: string | null | undefined,
) => {
	if (!requestHost || !panelHost) return false;
	try {
		const { hostname, port } = new URL(`http://${requestHost}`);
		if (Number(port) === KUKERNET_PANEL_PORT) return false;
		return hostname === panelHost.trim().toLowerCase();
	} catch {
		return false;
	}
};

export const togglePanelPort = async (enable: boolean) => {
	const resourceType = await getDockerResourceType("kukernet");
	if (resourceType !== "service") {
		throw new Error(
			"The KukerNet panel is not running as a Docker Swarm service, the port can't be managed from the UI",
		);
	}
	const publishFlag = enable
		? `--publish-add published=${KUKERNET_PANEL_PORT},target=${KUKERNET_PANEL_PORT},mode=host`
		: `--publish-rm published=${KUKERNET_PANEL_PORT},target=${KUKERNET_PANEL_PORT},mode=host --publish-rm published=${KUKERNET_PANEL_PORT},target=${KUKERNET_PANEL_PORT},mode=ingress`;
	await execAsync(`docker service update --detach ${publishFlag} kukernet`);
};

export const checkPortInUse = async (
	port: number,
	serverId?: string,
): Promise<{ isInUse: boolean; conflictingContainer?: string }> => {
	try {
		// Check if port is in use by a Docker container
		const dockerCommand = `docker ps -a --format '{{.Names}}' | grep -v '^kukernet-traefik$' | while read name; do docker port "$name" 2>/dev/null | grep -q ':${port}' && echo "$name" && break; done || true`;
		const { stdout: dockerOut } = serverId
			? await execAsyncRemote(serverId, dockerCommand)
			: await execAsync(dockerCommand);

		const container = dockerOut.trim();

		if (container) {
			return {
				isInUse: true,
				conflictingContainer: `container "${container}"`,
			};
		}

		// Check if port is in use by a host-level service (non-Docker)
		// KukerNet runs inside a container, so we spawn an ephemeral container
		// with --net=host to share the host's network stack and use nc -z to
		// check if something is listening on the port
		const hostCommand = `docker run --rm --net=host busybox sh -c 'nc -z 0.0.0.0 ${port} 2>/dev/null && echo in_use || echo free'`;
		const { stdout: hostOut } = serverId
			? await execAsyncRemote(serverId, hostCommand)
			: await execAsync(hostCommand);

		if (hostOut.includes("in_use")) {
			return {
				isInUse: true,
				conflictingContainer: "a host-level service",
			};
		}

		return { isInUse: false };
	} catch (error) {
		console.error("Error checking port availability:", error);
		return { isInUse: false };
	}
};

export const writeTraefikSetup = async (input: TraefikOptions) => {
	const resourceType = await getDockerResourceType(
		"kukernet-traefik",
		input.serverId,
	);

	if (resourceType === "service") {
		await initializeTraefikService({
			env: input.env,
			additionalPorts: input.additionalPorts,
			serverId: input.serverId,
		});
		await reconnectServicesToTraefik(input.serverId);
	} else if (resourceType === "standalone") {
		await initializeStandaloneTraefik({
			env: input.env,
			additionalPorts: input.additionalPorts,
			serverId: input.serverId,
		});

		await reconnectServicesToTraefik(input.serverId);
	} else {
		throw new Error("Traefik resource type not found");
	}
};

const splitImageReference = (image: string) => {
	// Swarm service images carry a @sha256 digest.
	const reference = image.split("@")[0] ?? "";
	const tagStart = reference.lastIndexOf(":");
	// A colon followed by a slash is a registry port, not a tag.
	if (tagStart === -1 || reference.slice(tagStart).includes("/")) {
		return { repository: reference, tag: null };
	}
	return {
		repository: reference.slice(0, tagStart),
		tag: reference.slice(tagStart + 1),
	};
};

export const parseTraefikImageVersion = (image: string) => {
	const { tag } = splitImageReference(image);
	return tag ? (semver.coerce(tag)?.version ?? null) : null;
};

// The exec helpers have no timeout of their own.
const rejectAfter = <T>(promise: Promise<T>, ms: number, message: string) => {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const deadline = new Promise<never>((_, reject) => {
		timer = setTimeout(() => reject(new Error(message)), ms);
	});
	return Promise.race([promise, deadline]).finally(() => clearTimeout(timer));
};

const OFFICIAL_TRAEFIK_REPOSITORIES = [
	"traefik",
	"library/traefik",
	"docker.io/traefik",
	"docker.io/library/traefik",
];

type TraefikVersionStatus =
	| "not-found"
	| "custom"
	| "unknown"
	| "outdated"
	| "up-to-date"
	| "newer";

export const getTraefikOverview = async (serverId?: string) => {
	const recommendedVersion = TRAEFIK_VERSION;

	// Unlike getDockerResourceType, an unreachable server throws instead of
	// being reported as a missing Traefik.
	const command = `
if ! docker info >/dev/null 2>&1; then
	echo "docker-unavailable"
elif docker service inspect kukernet-traefik >/dev/null 2>&1; then
	task=$(docker service ps kukernet-traefik --filter desired-state=running --no-trunc -q | head -n 1)
	[ -z "$task" ] && task=$(docker service ps kukernet-traefik --no-trunc -q | head -n 1)
	if [ -n "$task" ]; then
		docker inspect "$task" --format '{{.Spec.ContainerSpec.Image}}|{{.Status.State}}|{{.Status.Timestamp}}'
	else
		echo "$(docker service inspect kukernet-traefik --format '{{.Spec.TaskTemplate.ContainerSpec.Image}}')|stopped|"
	fi
elif docker container inspect kukernet-traefik >/dev/null 2>&1; then
	docker container inspect kukernet-traefik --format '{{.Config.Image}}|{{.State.Status}}|{{.State.StartedAt}}'
else
	echo "missing"
fi`;
	const { stdout } = await rejectAfter(
		serverId ? execAsyncRemote(serverId, command) : execAsync(command),
		30_000,
		"Timed out reading the Traefik status from this server after 30 seconds.",
	);
	const output = stdout.trim();

	if (output === "docker-unavailable") {
		throw new Error(
			"Docker is not reachable on this server. Check that it is installed and running.",
		);
	}
	if (output === "missing") {
		return {
			state: null,
			startedAt: null,
			image: null,
			currentVersion: null,
			recommendedVersion,
			versionStatus: "not-found" as const,
		};
	}

	const [image = "", state = "", startedAt = ""] = output.split("|");
	const currentVersion = parseTraefikImageVersion(image);
	const target = semver.coerce(recommendedVersion)?.version;

	let versionStatus: TraefikVersionStatus = "up-to-date";
	if (
		!OFFICIAL_TRAEFIK_REPOSITORIES.includes(
			splitImageReference(image).repository,
		)
	) {
		versionStatus = "custom";
	} else if (!currentVersion || !target) {
		versionStatus = "unknown";
	} else if (semver.lt(currentVersion, target)) {
		versionStatus = "outdated";
	} else if (semver.gt(currentVersion, target)) {
		versionStatus = "newer";
	}

	return {
		state: state || null,
		startedAt: state === "running" && startedAt ? startedAt : null,
		image,
		currentVersion,
		recommendedVersion,
		versionStatus,
	};
};

// Stays under proxy timeouts (~100s); the download continues in the background.
export const pullTraefikImage = (serverId?: string) =>
	rejectAfter(
		ensureTraefikImage(serverId),
		90_000,
		"the download took longer than 90 seconds. It continues in the background, so try again in a minute.",
	);

export const reconnectServicesToTraefik = async (serverId?: string) => {
	const composeResult = await db.query.compose.findMany({
		where: and(
			...(serverId ? [eq(compose.serverId, serverId)] : []),
			eq(compose.isolatedDeployment, true),
		),
	});

	if (composeResult.length === 0) {
		return;
	}
	let commands = "";

	for (const compose of composeResult) {
		commands += `docker network connect ${compose.appName} $(docker ps --filter "name=kukernet-traefik" -q) >/dev/null 2>&1 || true\n`;
	}

	if (serverId) {
		await execAsyncRemote(serverId, commands);
	} else {
		await execAsync(commands);
	}
};

export const keepTraefikServiceConnected = async () => {
	const reconnect = () =>
		reconnectServicesToTraefik().catch((error) =>
			console.error("Failed to reconnect isolated networks to Traefik", error),
		);
	const watch = async () => {
		try {
			const standalone = await docker
				.getContainer("kukernet-traefik")
				.inspect()
				.then(
					() => true,
					() => false,
				);
			if (standalone) return;

			const events = await docker.getEvents({
				filters: {
					type: ["container"],
					event: ["start"],
					label: ["com.docker.swarm.service.name=kukernet-traefik"],
				},
			});
			let stopped = false;
			const restart = () => {
				if (stopped) return;
				stopped = true;
				setTimeout(watch, 5000);
			};
			events.on("data", reconnect);
			events.on("error", restart);
			events.on("end", restart);
			events.on("close", restart);
			await reconnect();
		} catch (error) {
			console.error("Failed to watch the Traefik service", error);
			setTimeout(watch, 5000);
		}
	};
	await watch();
};
