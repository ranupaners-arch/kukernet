import { exit } from "node:process";
import { setupDirectories } from "@kukernet/server/setup/config-paths";
import { initializePostgres } from "@kukernet/server/setup/postgres-setup";
import {
	initializeNetwork,
	initializeSwarm,
} from "@kukernet/server/setup/setup";
import {
	createDefaultMiddlewares,
	createDefaultServerTraefikConfig,
	createDefaultTraefikConfig,
	initializeStandaloneTraefik,
} from "@kukernet/server/setup/traefik-setup";

(async () => {
	try {
		setupDirectories();
		createDefaultMiddlewares();
		await initializeSwarm();
		await initializeNetwork();
		createDefaultTraefikConfig();
		createDefaultServerTraefikConfig();
		await initializeStandaloneTraefik();
		await initializePostgres();
		console.log("KukerNet setup completed");
		exit(0);
	} catch (e) {
		console.error("Error in kukernet setup", e);
	}
})();
