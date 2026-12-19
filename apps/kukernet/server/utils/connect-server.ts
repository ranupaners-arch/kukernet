import { open } from "node:fs/promises";
import {
	type ConnectTokenPayload,
	createServer,
	decodeConnectToken,
	findAllDeploymentsByServerId,
	serverSetup,
	verifyConnectToken,
} from "@kukernet/server";
import { db } from "@kukernet/server/db";
import {
	checkPermission,
	findMemberByUserId,
} from "@kukernet/server/services/permission";
import { and, eq, isNull } from "drizzle-orm";
import type { z } from "zod";
import { audit } from "@/server/api/utils/audit";
import {
	type apiCreateServer,
	organization,
	sshKeys,
} from "@/server/db/schema";
import { applyDockerCleanupSchedule } from "@/server/utils/docker-cleanup";

export const createServerWithSideEffects = async ({
	input,
	organizationId,
	actor,
}: {
	input: z.infer<typeof apiCreateServer>;
	organizationId: string;
	actor: { id: string; email: string; role: string };
}) => {
	const newServer = await createServer(input, organizationId);
	try {
		await applyDockerCleanupSchedule(
			newServer.serverId,
			organizationId,
			input.enableDockerCleanup,
		);
	} catch (error) {
		console.error("Failed to schedule docker cleanup:", error);
	}
	await audit(
		{ user: actor, session: { activeOrganizationId: organizationId } },
		{
			action: "create",
			resourceType: "server",
			resourceId: newServer.serverId,
			resourceName: newServer.name,
		},
	);
	return newServer;
};

type VerifiedToken =
	| { status: "invalid" | "expired" }
	| {
			status: "valid";
			payload: ConnectTokenPayload;
			sshKey: typeof sshKeys.$inferSelect;
	  };

export const resolveConnectToken = async (
	token: string,
): Promise<VerifiedToken> => {
	const payload = decodeConnectToken(token);
	if (!payload) return { status: "invalid" };
	const sshKey = await db.query.sshKeys.findFirst({
		where: eq(sshKeys.sshKeyId, payload.sshKeyId),
	});
	if (!sshKey) return { status: "invalid" };
	const status = verifyConnectToken(token, sshKey.privateKey);
	if (status !== "valid") return { status };
	return { status, payload, sshKey };
};

const SETUP_LOG_BYTES = 64 * 1024;

export const readServerSetupLog = async (serverId: string) => {
	const deployments = await findAllDeploymentsByServerId(serverId);
	const setup = deployments.find((item) => item.title === "Setup Server");
	if (!setup) return null;
	let log = "";
	try {
		const file = await open(setup.logPath, "r");
		try {
			const { size } = await file.stat();
			const length = Math.min(size, SETUP_LOG_BYTES);
			const { buffer } = await file.read(
				Buffer.alloc(length),
				0,
				length,
				size - length,
			);
			log = buffer.toString("utf8");
		} finally {
			await file.close();
		}
	} catch {}
	return { status: setup.status, log };
};

export const registerConnectedServer = async ({
	token,
	ipAddress,
	setup = false,
}: {
	token: string;
	ipAddress: string | null;
	setup?: boolean;
}): Promise<{ status: number; message: string; serverId?: string }> => {
	const resolved = await resolveConnectToken(token);
	if (resolved.status !== "valid") {
		return resolved.status === "expired"
			? {
					status: 410,
					message: "This command expired. Generate a new one in KukerNet.",
				}
			: {
					status: 400,
					message: "This command is not valid. Generate a new one in KukerNet.",
				};
	}
	if (!ipAddress) {
		return {
			status: 400,
			message: "Could not detect this server's IP address.",
		};
	}

	const { payload, sshKey } = resolved;
	const organizationId = sshKey.organizationId;
	let member: Awaited<ReturnType<typeof findMemberByUserId>>;
	try {
		member = await findMemberByUserId(payload.userId, organizationId);
		await checkPermission(
			{
				user: { id: payload.userId },
				session: { activeOrganizationId: organizationId },
			},
			{ server: ["create"] },
		);
	} catch {
		return {
			status: 403,
			message: "The user who generated this command can no longer add servers.",
		};
	}

	const org = await db.query.organization.findFirst({
		where: eq(organization.id, organizationId),
		columns: { ownerId: true },
	});
	if (!org) {
		return {
			status: 403,
			message: "You cannot create more servers. Upgrade your plan in KukerNet.",
		};
	}

	const [claimed] = await db
		.update(sshKeys)
		.set({ lastUsedAt: new Date().toISOString() })
		.where(
			and(eq(sshKeys.sshKeyId, sshKey.sshKeyId), isNull(sshKeys.lastUsedAt)),
		)
		.returning({ sshKeyId: sshKeys.sshKeyId });
	if (!claimed) {
		return { status: 409, message: "This command was already used." };
	}
	const releaseCommand = () =>
		db
			.update(sshKeys)
			.set({ lastUsedAt: null })
			.where(eq(sshKeys.sshKeyId, sshKey.sshKeyId));

	let newServer: Awaited<ReturnType<typeof createServerWithSideEffects>>;
	try {
		newServer = await createServerWithSideEffects({
			input: {
				name: sshKey.name,
				description: sshKey.description ?? "",
				ipAddress,
				port: 22,
				username: "root",
				sshKeyId: sshKey.sshKeyId,
				serverType: payload.serverType,
				enableDockerCleanup: payload.enableDockerCleanup,
			},
			organizationId,
			actor: {
				id: member.user.id,
				email: member.user.email,
				role: member.role,
			},
		});
	} catch (error) {
		await releaseCommand();
		throw error;
	}

	if (setup) {
		void serverSetup(newServer.serverId).catch((error) => {
			console.error("Failed to set up the connected server:", error);
		});
	}

	return {
		status: 200,
		message: `Server "${newServer.name.replace(/\p{Cc}/gu, "")}" is connected. ${setup ? "KukerNet is installing Docker and the rest of its requirements now. Go back to KukerNet to follow the progress." : "Go back to KukerNet to complete the setup."}`,
		serverId: newServer.serverId,
	};
};
