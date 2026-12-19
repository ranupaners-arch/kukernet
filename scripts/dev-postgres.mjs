// Helper for scripts/dev.mjs: runs a local embedded Postgres until it receives SIGTERM/SIGINT.
// Usage: node dev-postgres.mjs <toolsDir> <port>
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const [tools, port] = process.argv.slice(2);
const pgDir = join(tools, "pg");
const require = createRequire(join(pgDir, "package.json"));
const { default: EmbeddedPostgres } = await import(
	pathToFileURL(require.resolve("embedded-postgres")).href
);

const databaseDir = join(pgDir, "data");
const pg = new EmbeddedPostgres({
	databaseDir,
	user: "kukernet",
	password: "kukernet",
	port: Number(port),
	persistent: true,
	onLog: () => {},
	onError: (error) => console.error(error),
});

if (!existsSync(join(databaseDir, "PG_VERSION"))) await pg.initialise();
await pg.start();
try {
	await pg.createDatabase("kukernet");
} catch {
	// database already exists
}
console.log("POSTGRES READY");

const shutdown = async () => {
	await pg.stop();
	process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
setInterval(() => {}, 1 << 30);
