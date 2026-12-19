import { db } from "@kukernet/server/db";
import type {
	AuditAction,
	AuditResourceType,
} from "@kukernet/server/db/schema";
import { auditLog } from "@kukernet/server/db/schema";
import {
	emitAuditEvent,
	redactAuditValue,
} from "@kukernet/server/lib/audit-stream";
import { and, desc, eq, gte, ilike, lte, type SQL } from "drizzle-orm";

export type { AuditAction, AuditResourceType };

export const AUDIT_ACTIONS = [
	"create",
	"update",
	"delete",
	"deploy",
	"cancel",
	"redeploy",
	"login",
	"logout",
	"restore",
	"download",
	"run",
	"start",
	"stop",
	"reload",
	"rebuild",
	"move",
	"export",
	"import",
] as const satisfies readonly AuditAction[];

export const AUDIT_RESOURCE_TYPES = [
	"project",
	"service",
	"environment",
	"deployment",
	"user",
	"customRole",
	"domain",
	"certificate",
	"registry",
	"server",
	"sshKey",
	"gitProvider",
	"destination",
	"notification",
	"settings",
	"session",
	"port",
	"redirect",
	"security",
	"schedule",
	"backup",
	"volumeBackup",
	"docker",
] as const satisfies readonly AuditResourceType[];

export interface CreateAuditLogInput {
	organizationId: string;
	userId: string;
	userEmail: string;
	userRole: string;
	action: AuditAction;
	resourceType: AuditResourceType;
	resourceId?: string;
	resourceName?: string;
	metadata?: Record<string, unknown>;
	requestId?: string;
}

/**
 * Records who did what. Never throws: a failed write is logged and the
 * caller's operation carries on.
 */
export const createAuditLog = async ({
	metadata,
	requestId: _requestId,
	...entry
}: CreateAuditLogInput) => {
	emitAuditEvent({
		source: "domain",
		...entry,
		metadata: redactAuditValue(metadata),
	});
	try {
		await db.insert(auditLog).values({
			...entry,
			metadata: metadata === undefined ? undefined : JSON.stringify(metadata),
		});
	} catch (error) {
		console.error("[audit-log] could not store entry:", error);
	}
};

export interface GetAuditLogsInput {
	organizationId: string;
	userId?: string;
	userEmail?: string;
	resourceName?: string;
	action?: AuditAction;
	resourceType?: AuditResourceType;
	from?: Date;
	to?: Date;
	limit?: number;
	offset?: number;
}

const buildFilters = (input: GetAuditLogsInput): SQL | undefined => {
	const filters: (SQL | undefined)[] = [
		eq(auditLog.organizationId, input.organizationId),
		input.userId ? eq(auditLog.userId, input.userId) : undefined,
		input.userEmail
			? ilike(auditLog.userEmail, `%${input.userEmail}%`)
			: undefined,
		input.resourceName
			? ilike(auditLog.resourceName, `%${input.resourceName}%`)
			: undefined,
		input.action ? eq(auditLog.action, input.action) : undefined,
		input.resourceType
			? eq(auditLog.resourceType, input.resourceType)
			: undefined,
		input.from ? gte(auditLog.createdAt, input.from) : undefined,
		input.to ? lte(auditLog.createdAt, input.to) : undefined,
	];
	return and(...filters);
};

/** Newest entries first, plus the total count for pagination. */
export const getAuditLogs = async (input: GetAuditLogsInput) => {
	const where = buildFilters(input);
	const [logs, total] = await Promise.all([
		db
			.select()
			.from(auditLog)
			.where(where)
			.orderBy(desc(auditLog.createdAt))
			.limit(input.limit ?? 50)
			.offset(input.offset ?? 0),
		db.$count(auditLog, where),
	]);
	return { logs, total };
};
