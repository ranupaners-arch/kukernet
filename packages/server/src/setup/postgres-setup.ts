import type { CreateServiceOptions } from "dockerode";
import { docker } from "../constants";
import { dbUrl } from "../db/constants";
import { pullImage } from "../utils/docker/utils";

/** Local development Postgres for `pnpm run setup`; its credentials come from DATABASE_URL. */
export const initializePostgres = async () => {
	const imageName = "postgres:16";
	const containerName = "kukernet-postgres";
	const { username, password, pathname } = new URL(dbUrl);
	const settings: CreateServiceOptions = {
		Name: containerName,
		TaskTemplate: {
			ContainerSpec: {
				Image: imageName,
				Env: [
					`POSTGRES_USER=${decodeURIComponent(username)}`,
					`POSTGRES_DB=${pathname.slice(1)}`,
					`POSTGRES_PASSWORD=${decodeURIComponent(password)}`,
				],
				Mounts: [
					{
						Type: "volume",
						Source: "kukernet-postgres",
						Target: "/var/lib/postgresql/data",
					},
				],
			},
			Networks: [{ Target: "kukernet-network" }],
			Placement: {
				Constraints: ["node.role==manager"],
			},
		},
		Mode: {
			Replicated: {
				Replicas: 1,
			},
		},
		...(process.env.NODE_ENV === "development" && {
			EndpointSpec: {
				Ports: [
					{
						TargetPort: 5432,
						PublishedPort: 5432,
						Protocol: "tcp",
						PublishMode: "host",
					},
				],
			},
		}),
	};
	try {
		await pullImage(imageName);

		const service = docker.getService(containerName);
		const inspect = await service.inspect();
		await service.update({
			version: Number.parseInt(inspect.Version.Index),
			...settings,
		});
		console.log("Postgres Started ✅");
	} catch (_) {
		try {
			await docker.createService(settings);
		} catch (error: any) {
			if (error?.statusCode !== 409) {
				throw error;
			}
			console.log("Postgres service already exists, continuing...");
		}
		console.log("Postgres Not Found: Starting ✅");
	}
};
