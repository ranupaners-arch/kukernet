import { sendExpoPushToOrganization } from "@kukernet/server/utils/notifications/expo-push";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/server/db";
import { mobilePushTokens } from "@/server/db/schema";
import { createTRPCRouter, protectedProcedure } from "../trpc";

const expoToken = z
	.string()
	.trim()
	.regex(/^Expo(nent)?PushToken\[.+\]$/, "Token push Expo tidak valid");

export const mobilePushRouter = createTRPCRouter({
	register: protectedProcedure
		.input(
			z.object({
				token: expoToken,
				platform: z.enum(["android", "ios"]).default("android"),
				deviceName: z.string().trim().max(120).optional(),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			const now = new Date().toISOString();
			await db
				.insert(mobilePushTokens)
				.values({
					organizationId: ctx.session.activeOrganizationId,
					userId: ctx.user.id,
					token: input.token,
					platform: input.platform,
					deviceName: input.deviceName ?? null,
					updatedAt: now,
				})
				.onConflictDoUpdate({
					target: mobilePushTokens.token,
					set: {
						organizationId: ctx.session.activeOrganizationId,
						userId: ctx.user.id,
						platform: input.platform,
						deviceName: input.deviceName ?? null,
						updatedAt: now,
					},
				});
			return { registered: true as const };
		}),

	unregister: protectedProcedure
		.input(z.object({ token: expoToken }))
		.mutation(async ({ input, ctx }) => {
			await db
				.delete(mobilePushTokens)
				.where(
					and(
						eq(mobilePushTokens.token, input.token),
						eq(mobilePushTokens.userId, ctx.user.id),
					),
				);
			return { registered: false as const };
		}),

	status: protectedProcedure.query(async ({ ctx }) => {
		const rows = await db
			.select({ id: mobilePushTokens.id })
			.from(mobilePushTokens)
			.where(
				and(
					eq(
						mobilePushTokens.organizationId,
						ctx.session.activeOrganizationId,
					),
					eq(mobilePushTokens.userId, ctx.user.id),
				),
			);
		return { devices: rows.length };
	}),

	test: protectedProcedure.mutation(async ({ ctx }) => {
		return sendExpoPushToOrganization(ctx.session.activeOrganizationId, {
			title: "KukerNet Mobile",
			body: "Push notification KukerNet sudah jalan.",
			data: { type: "test" },
		});
	}),
});
