import { addKukernetNetworkToRoot } from "@kukernet/server";
import { describe, expect, it } from "vitest";

describe("addKukernetNetworkToRoot", () => {
	it("should create network object if networks is undefined", () => {
		const result = addKukernetNetworkToRoot(undefined);
		expect(result).toEqual({ "kukernet-network": { external: true } });
	});

	it("should add network to an empty object", () => {
		const result = addKukernetNetworkToRoot({});
		expect(result).toEqual({ "kukernet-network": { external: true } });
	});

	it("should not modify existing network configuration", () => {
		const existing = { "kukernet-network": { external: false } };
		const result = addKukernetNetworkToRoot(existing);
		expect(result).toEqual({ "kukernet-network": { external: true } });
	});

	it("should add network alongside existing networks", () => {
		const existing = { "other-network": { external: true } };
		const result = addKukernetNetworkToRoot(existing);
		expect(result).toEqual({
			"other-network": { external: true },
			"kukernet-network": { external: true },
		});
	});
});
