// Provisioning KukerHub di atas KukerNet sendiri: tiap layanan pelanggan
// dipetakan ke satu compose KukerNet (docker-compose, source raw) di project
// "KukerHub". Adapter jujur soal status: kalau Docker tidak ada di server ini,
// create/suspend/unsuspend/terminate melaporkan error apa adanya dan tidak
// mengklaim container jalan. Tidak ada VPS eksternal yang disentuh di sini.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import {
	createCompose,
	deployCompose,
	findComposeById,
	removeCompose,
	startCompose,
	stopCompose,
} from "@kukernet/server/services/compose";
import { createProject } from "@kukernet/server/services/project";
import { and, eq } from "drizzle-orm";
import { db } from "@/server/db";
import { compose, environments, projects } from "@/server/db/schema";

const execFileAsync = promisify(execFile);

export interface ProvisionInput {
	organizationId: string;
	userId: string;
	serviceId: string;
	label: string;
	image?: string;
}

export interface ProvisionResult {
	ref: string;
	appName: string;
	note: string;
}

export interface ProvisioningAdapter {
	readonly name: string;
	health(): Promise<{ connected: boolean; note: string }>;
	create(input: ProvisionInput): Promise<ProvisionResult>;
	suspend(ref: string): Promise<{ note: string }>;
	unsuspend(ref: string): Promise<{ note: string }>;
	terminate(ref: string): Promise<{ note: string }>;
	status(ref: string): Promise<{
		exists: boolean;
		composeStatus: string | null;
		appName: string | null;
	}>;
}

const DEFAULT_IMAGE = "nginx:alpine";

function composeFileFor(label: string, image: string): string {
	const safeImage = /^[a-zA-Z0-9._\-/:@]+$/.test(image) ? image : DEFAULT_IMAGE;
	return [
		"services:",
		"  app:",
		`    image: ${safeImage}`,
		"    restart: unless-stopped",
		"    labels:",
		"      - kukerhub.managed=true",
		`      - kukerhub.service=${label.replace(/[^a-zA-Z0-9._-]/g, "-")}`,
		"",
	].join("\n");
}

async function dockerAvailable(): Promise<boolean> {
	try {
		await execFileAsync("docker", ["--version"], { timeout: 5_000 });
		return true;
	} catch {
		return false;
	}
}

async function ensureKukerHubEnvironment(
	organizationId: string,
	userId: string,
): Promise<string> {
	const existing = await db
		.select({ environmentId: environments.environmentId })
		.from(environments)
		.innerJoin(projects, eq(environments.projectId, projects.projectId))
		.where(
			and(
				eq(projects.organizationId, organizationId),
				eq(projects.name, "KukerHub"),
			),
		)
		.limit(1);
	if (existing[0]) return existing[0].environmentId;
	const created = await createProject(
		{ name: "KukerHub", description: "Layanan pelanggan KukerHub" },
		organizationId,
		userId,
	);
	return created.environment.environmentId;
}

function errorNote(action: string, error: unknown): string {
	const message = error instanceof Error ? error.message : String(error);
	return `${action} gagal di server ini: ${message.slice(0, 300)}`;
}

export const kukernetComposeAdapter: ProvisioningAdapter = {
	name: "kukernet-compose",

	async health() {
		const docker = await dockerAvailable();
		return docker
			? {
					connected: true,
					note: "Docker tersedia di server KukerNet ini, provisioning compose bisa jalan.",
				}
			: {
					connected: false,
					note: "Docker tidak ditemukan di server ini, container pelanggan belum bisa dijalankan di sini. Catatan compose tetap dibuat dan statusnya jujur error sampai server tujuan punya Docker.",
				};
	},

	async create(input) {
		const environmentId = await ensureKukerHubEnvironment(
			input.organizationId,
			input.userId,
		);
		const created = await createCompose({
			name: `KukerHub ${input.label}`,
			description: `Layanan KukerHub ${input.serviceId}`,
			environmentId,
			composeType: "docker-compose",
			sourceType: "raw",
			composeFile: composeFileFor(input.label, input.image || DEFAULT_IMAGE),
		});
		try {
			await deployCompose({
				composeId: created.composeId,
				titleLog: "Provisioning KukerHub",
				descriptionLog: `Layanan ${input.label}`,
			});
		} catch (error) {
			// Compose tercatat di KukerNet, container belum tentu jalan.
			throw Object.assign(new Error(errorNote("Deploy container", error)), {
				ref: created.composeId,
				appName: created.appName,
			});
		}
		return {
			ref: created.composeId,
			appName: created.appName,
			note: `Container ${created.appName} dideploy di KukerNet.`,
		};
	},

	async suspend(ref) {
		await stopCompose(ref);
		return { note: "Container dihentikan (suspend)." };
	},

	async unsuspend(ref) {
		await startCompose(ref);
		return { note: "Container dijalankan lagi (unsuspend)." };
	},

	async terminate(ref) {
		const target = await findComposeById(ref);
		const docker = await dockerAvailable();
		const note = docker
			? "Container dan catatan compose dihapus."
			: "Docker tidak ada di server ini, jadi tidak ada container yang dibersihkan di sini; catatan compose dihapus.";
		try {
			await removeCompose(target, false);
		} catch (error) {
			if (docker) throw error;
			// Tanpa Docker tidak ada container yang bisa tertinggal di server ini.
		}
		await db.delete(compose).where(eq(compose.composeId, ref));
		return { note };
	},

	async status(ref) {
		const rows = await db
			.select({
				composeStatus: compose.composeStatus,
				appName: compose.appName,
			})
			.from(compose)
			.where(eq(compose.composeId, ref))
			.limit(1);
		return {
			exists: Boolean(rows[0]),
			composeStatus: rows[0]?.composeStatus ?? null,
			appName: rows[0]?.appName ?? null,
		};
	},
};

export function provisioningStatus(adapter: ProvisioningAdapter | null) {
	const required = ["create", "suspend", "unsuspend", "terminate", "health"];
	const missing = required.filter(
		(name) =>
			typeof (adapter as unknown as Record<string, unknown> | null)?.[name] !==
			"function",
	);
	return missing.length
		? { connected: false, missing }
		: { connected: true, missing: [] as string[] };
}
