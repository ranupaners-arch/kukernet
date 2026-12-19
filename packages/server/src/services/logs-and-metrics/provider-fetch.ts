import { type LookupAddress, lookup } from "node:dns";
import { BlockList, isIP, type LookupFunction } from "node:net";
import { Agent } from "undici";

export const PROVIDER_REQUEST_TIMEOUT_MS = 15_000;

const metadataAddresses = new BlockList();
metadataAddresses.addSubnet("169.254.0.0", 16, "ipv4");
metadataAddresses.addSubnet("fe80::", 10, "ipv6");
metadataAddresses.addAddress("fd00:ec2::254", "ipv6");

const isBlockedAddress = (address: string): boolean => {
	const ip = address.replace(/^\[|\]$/g, "");
	const family = isIP(ip);
	if (family === 0) {
		return false;
	}
	const type = family === 4 ? "ipv4" : "ipv6";
	return metadataAddresses.check(ip, type);
};

const METADATA_HOSTNAMES = new Set([
	"metadata.google.internal",
	"metadata.goog",
]);

class BlockedEndpointError extends Error {
	constructor() {
		super(
			"This endpoint resolves to a blocked address (cloud metadata or private network) and can't be used here.",
		);
	}
}

const assertNotBlockedEndpoint = (rawUrl: string): void => {
	let url: URL;
	try {
		url = new URL(rawUrl);
	} catch {
		return;
	}
	if (
		METADATA_HOSTNAMES.has(url.hostname.toLowerCase()) ||
		isBlockedAddress(url.hostname)
	) {
		throw new BlockedEndpointError();
	}
};

// Checks the addresses the socket actually connects to; a separate pre-flight lookup could be answered differently (DNS rebinding).
export const guardedLookup: LookupFunction = (hostname, options, callback) => {
	lookup(hostname, { ...options, all: true }, (error, addresses) => {
		if (error) {
			callback(error, "");
			return;
		}
		const list = addresses as LookupAddress[];
		const first = list[0];
		if (!first) {
			callback(new Error(`No addresses found for ${hostname}`), "");
			return;
		}
		if (list.some((entry) => isBlockedAddress(entry.address))) {
			callback(new BlockedEndpointError(), "");
			return;
		}
		if (options.all) {
			callback(null, list);
		} else {
			callback(null, first.address, first.family);
		}
	});
};

const guardedAgent = new Agent({ connect: { lookup: guardedLookup } });

export const guardedFetch: typeof fetch = async (input, init) => {
	assertNotBlockedEndpoint(
		input instanceof Request ? input.url : String(input),
	);
	try {
		return await fetch(input, {
			...init,
			redirect: "error",
			// @ts-expect-error Node's fetch accepts an undici dispatcher, but lib.dom's RequestInit doesn't declare it.
			dispatcher: guardedAgent,
		});
	} catch (error) {
		if (error instanceof Error && error.cause instanceof BlockedEndpointError) {
			throw error.cause;
		}
		throw error;
	}
};

export const providerFetch = (url: string, init: RequestInit = {}) =>
	guardedFetch(url, {
		...init,
		signal: AbortSignal.timeout(PROVIDER_REQUEST_TIMEOUT_MS),
	});
