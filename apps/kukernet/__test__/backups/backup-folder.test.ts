import { getBackupFolder } from "@kukernet/server/utils/backups/utils";
import { describe, expect, it } from "vitest";

const pg = {
	prefix: "/",
	appName: "backup-a",
	postgres: { appName: "pg-app" },
};

describe("getBackupFolder", () => {
	it("keeps a folder per service under the default prefix", () => {
		expect(getBackupFolder(pg as never)).toBe("pg-app/");
	});

	it("puts the service folder inside a custom prefix", () => {
		expect(
			getBackupFolder({ ...pg, prefix: "/kukernet/server1/" } as never),
		).toBe("kukernet/server1/pg-app/");
	});

	it("uses the compose service and the web-server backup folders", () => {
		expect(
			getBackupFolder({
				...pg,
				prefix: "kukernet",
				postgres: null,
				compose: { appName: "cmp" },
				serviceName: "db",
			} as never),
		).toBe("kukernet/cmp_db/");
		expect(
			getBackupFolder({ prefix: "kukernet", appName: "backup-web" } as never),
		).toBe("kukernet/backup-web/");
	});
});
