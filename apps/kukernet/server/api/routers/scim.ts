import { db } from "@kukernet/server/db";
import { scimProvider } from "@kukernet/server/db/schema";
import { requestToHeaders } from "@kukernet/server/index";
import { auth } from "@kukernet/server/lib/auth";
import { TRPCError } from "@trpc/server";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import {
	adminProcedure,
	createTRPCRouter,
	requireSensitiveVerification,
} from "@/server/api/trpc";

const connectionId = z
	.string()
	.min(1)
	.max(64)
	.regex(
		/^[a-z0-9][a-z0-9-]*$/,
		"Provider ID must be lowercase alphanumeric with optional dashes",
	);

const byProviderInput = z.object({ providerId: connectionId });

export const scimRouter = createTRPCRouter({
	listProviders: adminProcedure.query(({ ctx }) =>
		db.query.scimProvider.findMany({
			where: eq(scimProvider.organizationId, ctx.session.activeOrganizationId),
			columns: { id: true, providerId: true, organizationId: true },
			orderBy: [asc(scimProvider.providerId)],
		}),
	),

	generateToken: adminProcedure
		.use(requireSensitiveVerification)
		.input(byProviderInput)
		.mutation(async ({ ctx, input }) => {
			// Provider IDs are unique across the instance.
			const taken = await db.query.scimProvider.findFirst({
				where: eq(scimProvider.providerId, input.providerId),
				columns: { id: true },
			});
			if (taken) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "A SCIM provider with this ID already exists",
				});
			}

			const { scimToken } = await auth.generateSCIMToken({
				body: {
					providerId: input.providerId,
					organizationId: ctx.session.activeOrganizationId,
				},
				headers: requestToHeaders(ctx.req),
			});
			return { scimToken, providerId: input.providerId };
		}),

	deleteProvider: adminProcedure
		.use(requireSensitiveVerification)
		.input(byProviderInput)
		.mutation(async ({ ctx, input }) => {
			const removed = await db
				.delete(scimProvider)
				.where(
					and(
						eq(scimProvider.providerId, input.providerId),
						eq(scimProvider.organizationId, ctx.session.activeOrganizationId),
					),
				)
				.returning({ id: scimProvider.id });
			if (removed.length === 0) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message:
						"SCIM provider not found or you do not have permission to delete it",
				});
			}
			return { success: true };
		}),
});
