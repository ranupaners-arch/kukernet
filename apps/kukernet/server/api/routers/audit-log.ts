import {
	AUDIT_ACTIONS,
	AUDIT_RESOURCE_TYPES,
	getAuditLogs,
} from "@kukernet/server/services/audit-log";
import { z } from "zod";
import { createTRPCRouter, withPermission } from "../trpc";

/** Upper bound for one export, so a huge history can't exhaust memory. */
const EXPORT_LIMIT = 10_000;

const filters = z.object({
	userId: z.string().optional(),
	userEmail: z.string().optional(),
	resourceName: z.string().optional(),
	action: z.enum(AUDIT_ACTIONS).optional(),
	resourceType: z.enum(AUDIT_RESOURCE_TYPES).optional(),
	from: z.date().optional(),
	to: z.date().optional(),
});

const readAuditLog = withPermission("auditLog", "read");

export const auditLogRouter = createTRPCRouter({
	all: readAuditLog
		.input(
			filters.extend({
				limit: z.number().int().min(1).max(500).default(50),
				offset: z.number().int().min(0).default(0),
			}),
		)
		.query(async ({ ctx, input }) => ({
			...(await getAuditLogs({
				...input,
				organizationId: ctx.session.activeOrganizationId,
			})),
			exportLimit: EXPORT_LIMIT,
		})),

	export: readAuditLog.input(filters).query(({ ctx, input }) =>
		getAuditLogs({
			...input,
			organizationId: ctx.session.activeOrganizationId,
			limit: EXPORT_LIMIT,
		}),
	),
});
