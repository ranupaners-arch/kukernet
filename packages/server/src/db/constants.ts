import fs from "node:fs";

export const {
	DATABASE_URL,
	POSTGRES_PASSWORD_FILE,
	POSTGRES_USER = "kukernet",
	POSTGRES_DB = "kukernet",
	POSTGRES_HOST = "kukernet-postgres",
	POSTGRES_PORT = "5432",
} = process.env;

export function readSecret(path: string): string {
	try {
		return fs.readFileSync(path, "utf8").trim();
	} catch {
		throw new Error(`Cannot read secret at ${path}`);
	}
}
export let dbUrl: string;
if (DATABASE_URL) {
	// Compatibilidad legacy / overrides
	dbUrl = DATABASE_URL;
} else if (POSTGRES_PASSWORD_FILE) {
	const password = readSecret(POSTGRES_PASSWORD_FILE);
	dbUrl = `postgres://${POSTGRES_USER}:${encodeURIComponent(
		password,
	)}@${POSTGRES_HOST}:${POSTGRES_PORT}/${POSTGRES_DB}`;
} else if (process.env.NODE_ENV === "production") {
	throw new Error(
		"Database is not configured. Set DATABASE_URL, or POSTGRES_PASSWORD_FILE pointing to a Docker secret (install.sh does this).",
	);
} else {
	// Matches the local Postgres started by `pnpm run dev` (scripts/dev-postgres.mjs).
	dbUrl = "postgres://kukernet:kukernet@localhost:5432/kukernet";
}
