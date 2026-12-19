// One-command local dev: `pnpm run dev` (or `npm run dev`) from the repo root.
//
// Prepares what is missing, all inside the repo (.tools/ is git-ignored):
//   1. Node 24 (the version the native modules are built for)
//   2. node_modules (pnpm install)
//   3. apps/kukernet/.env, including a random BETTER_AUTH_SECRET
//   4. a local Postgres (embedded-postgres) unless one already listens on the port
//   5. database migrations
// then starts the KukerNet dev server.
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import {
	appendFileSync,
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	renameSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import net from "node:net";
import { dirname, join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const appDir = join(root, "apps/kukernet");
const tools = process.env.DEV_TOOLS_DIR ?? join(root, ".tools");
const NODE_VERSION = "24.22.1";
const PG_PORT = Number(process.env.DEV_PG_PORT ?? 5432);

const log = (msg) => console.log(`[dev] ${msg}`);
const fail = (msg) => {
	console.error(`[dev] ${msg}`);
	process.exit(1);
};

const run = (cmd, args, opts = {}) =>
	spawnSync(cmd, args, { stdio: "inherit", ...opts });

const isListening = (port) =>
	new Promise((done) => {
		const socket = net.connect({ port, host: "127.0.0.1" });
		socket.once("connect", () => {
			socket.destroy();
			done(true);
		});
		socket.once("error", () => done(false));
	});

// 1. Node 24 -----------------------------------------------------------------
function ensureNode() {
	if (process.versions.node.split(".")[0] === NODE_VERSION.split(".")[0]) {
		return dirname(process.execPath);
	}
	const bin = join(tools, "node/bin");
	if (existsSync(join(bin, "node"))) return bin;

	const platform = { darwin: "darwin", linux: "linux" }[process.platform];
	const arch = { arm64: "arm64", x64: "x64" }[process.arch];
	if (!platform || !arch) {
		fail(`Install Node ${NODE_VERSION} manually (unsupported platform).`);
	}
	const name = `node-v${NODE_VERSION}-${platform}-${arch}`;
	log(
		`Node ${process.versions.node} found, downloading Node ${NODE_VERSION}...`,
	);
	mkdirSync(tools, { recursive: true });
	const tgz = join(tools, "node.tgz");
	const url = `https://nodejs.org/dist/v${NODE_VERSION}/${name}.tar.gz`;
	if (run("curl", ["-fL", "-C", "-", "--retry", "5", "-o", tgz, url]).status) {
		fail("Failed to download Node. Re-run to resume.");
	}
	if (run("tar", ["xzf", tgz, "-C", tools]).status)
		fail("Failed to extract Node.");
	rmSync(join(tools, "node"), { recursive: true, force: true });
	renameSync(join(tools, name), join(tools, "node"));
	rmSync(tgz);
	return bin;
}

const nodeBin = ensureNode();
const env = { ...process.env, PATH: `${nodeBin}:${process.env.PATH}` };
log(`Using Node from ${nodeBin}`);

// 2. Dependencies ---------------------------------------------------------------
if (!existsSync(join(root, "node_modules"))) {
	log("Installing dependencies (first run takes a while)...");
	if (
		run("pnpm", ["install", "--frozen-lockfile"], { cwd: root, env }).status
	) {
		fail("pnpm install failed.");
	}
}

// 3. .env ---------------------------------------------------------------------------
const envFile = join(appDir, ".env");
const newSecret = () => randomBytes(32).toString("base64url");
if (!existsSync(envFile)) {
	log("Creating apps/kukernet/.env");
	writeFileSync(
		envFile,
		[
			`DATABASE_URL="postgres://kukernet:kukernet@localhost:${PG_PORT}/kukernet"`,
			"PORT=3000",
			"NODE_ENV=development",
			`BETTER_AUTH_SECRET=${newSecret()}`,
			"",
		].join("\n"),
	);
} else if (
	!process.env.BETTER_AUTH_SECRET &&
	!/^BETTER_AUTH_SECRET=./m.test(readFileSync(envFile, "utf8"))
) {
	// Values encrypted with the old built-in secret stay readable (it is kept
	// as a decrypt fallback); existing sessions just need a new login.
	log("Adding a random BETTER_AUTH_SECRET to apps/kukernet/.env");
	const current = readFileSync(envFile, "utf8");
	appendFileSync(
		envFile,
		`${current.endsWith("\n") ? "" : "\n"}BETTER_AUTH_SECRET=${newSecret()}\n`,
	);
}

// 4. Postgres -------------------------------------------------------------------------
let pg = null;

function ensurePostgresPackage() {
	const dir = join(tools, "pg");
	if (existsSync(join(dir, "node_modules/embedded-postgres"))) return;
	log("Installing embedded Postgres...");
	mkdirSync(dir, { recursive: true });
	writeFileSync(
		join(dir, "package.json"),
		JSON.stringify({ name: "dev-pg", private: true, type: "module" }),
	);
	const npm = run(
		"npm",
		["install", "--no-audit", "--no-fund", "embedded-postgres"],
		{
			cwd: dir,
			env,
		},
	);
	if (npm.status) fail("Failed to install embedded-postgres.");
	// npm skips the postinstall that links the bundled libraries.
	const scoped = join(dir, "node_modules/@embedded-postgres");
	for (const pkg of readdirSync(scoped)) {
		const hydrate = join(scoped, pkg, "scripts/hydrate-symlinks.js");
		if (existsSync(hydrate)) run(join(nodeBin, "node"), [hydrate], { env });
	}
}

async function ensurePostgres() {
	if (await isListening(PG_PORT)) {
		log(`Postgres already listening on :${PG_PORT}, reusing it.`);
		return;
	}
	ensurePostgresPackage();
	log(`Starting local Postgres on :${PG_PORT}...`);
	pg = spawn(
		join(nodeBin, "node"),
		[join(root, "scripts/dev-postgres.mjs"), tools, String(PG_PORT)],
		{ stdio: ["ignore", "pipe", "inherit"], env },
	);
	await new Promise((ready, reject) => {
		pg.stdout.on("data", (chunk) => {
			if (String(chunk).includes("POSTGRES READY")) ready();
		});
		pg.once("exit", (code) => reject(new Error(`Postgres exited (${code})`)));
	}).catch((error) => fail(error.message));
}

await ensurePostgres();

// 5. Migrations ---------------------------------------------------------------------------
log("Running migrations...");
const migration = spawnSync(
	"pnpm",
	["--filter=kukernet", "run", "migration:run"],
	{ cwd: root, env, encoding: "utf8" },
);
if (migration.status) {
	console.error(migration.stdout, migration.stderr);
	fail("Migration failed.");
}

// 6. Dev server --------------------------------------------------------------------------
log("Starting KukerNet dev server...");
const app = spawn("pnpm", ["--filter=kukernet", "run", "dev"], {
	cwd: root,
	env,
	stdio: "inherit",
});

let stopping = false;
const stop = (code = 0) => {
	if (stopping) return;
	stopping = true;
	app.kill("SIGTERM");
	if (pg) {
		pg.once("exit", () => process.exit(code));
		pg.kill("SIGTERM");
		setTimeout(() => process.exit(code), 10_000).unref();
	} else {
		process.exit(code);
	}
};
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => stop(0));
app.once("exit", (code) => stop(code ?? 0));
