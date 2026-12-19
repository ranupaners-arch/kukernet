import { addKukernetNetworkToService } from "@kukernet/server";
import { describe, expect, it } from "vitest";

describe("addKukernetNetworkToService", () => {
	it("should add network to an empty array", () => {
		const result = addKukernetNetworkToService([]);
		expect(result).toEqual(["kukernet-network", "default"]);
	});

	it("should not add duplicate network to an array", () => {
		const result = addKukernetNetworkToService(["kukernet-network"]);
		expect(result).toEqual(["kukernet-network", "default"]);
	});

	it("should add network to an existing array with other networks", () => {
		const result = addKukernetNetworkToService(["other-network"]);
		expect(result).toEqual(["other-network", "kukernet-network", "default"]);
	});

	it("should add network to an object if networks is an object", () => {
		const result = addKukernetNetworkToService({ "other-network": {} });
		expect(result).toEqual({
			"other-network": {},
			"kukernet-network": {},
			default: {},
		});
	});

	it("should not duplicate default network when already present", () => {
		const result = addKukernetNetworkToService(["default", "kukernet-network"]);
		expect(result).toEqual(["default", "kukernet-network"]);
	});
});
