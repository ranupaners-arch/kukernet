import { removeScheduleJob, scheduleJob } from "@kukernet/server";
import { db } from "@kukernet/server/db";
import { deployments } from "@kukernet/server/db/schema/deployment";
import {
	createScheduleSchema,
	schedules,
	updateScheduleSchema,
} from "@kukernet/server/db/schema/schedule";
import { runCommand } from "@kukernet/server/index";
import {
	checkPermission,
	checkServicePermissionAndAccess,
	findMemberByUserId,
} from "@kukernet/server/services/permission";
import {
	assertHostScheduleAccess,
	assertScheduleTarget,
	createSchedule,
	deleteSchedule,
	findScheduleById,
	getScheduleServiceId,
	updateSchedule,
} from "@kukernet/server/services/schedule";
import { findServerById } from "@kukernet/server/services/server";
import { TRPCError } from "@trpc/server";
import { asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { audit } from "@/server/api/utils/audit";
import { createTRPCRouter, protectedProcedure } from "../trpc";

export const scheduleRouter = createTRPCRouter({
	create: protectedProcedure
		.input(createScheduleSchema)
		.mutation(async ({ input, ctx }) => {
			assertScheduleTarget(input);
			await assertHostScheduleAccess(ctx, input.scheduleType, input.serverId);

			const serviceId = getScheduleServiceId({
				...input,
				scheduleType: input.scheduleType ?? "application",
			});
			if (serviceId) {
				await checkServicePermissionAndAccess(ctx, serviceId, {
					schedule: ["create"],
				});
			} else {
				await checkPermission(ctx, { schedule: ["create"] });
			}
			const newSchedule = await createSchedule({
				...input,
				...(input.scheduleType === "kukernet-server" && {
					organizationId: ctx.session.activeOrganizationId,
				}),
			});

			if (newSchedule?.enabled) {
				scheduleJob(newSchedule);
			}
			await audit(ctx, {
				action: "create",
				resourceType: "schedule",
				resourceId: newSchedule?.scheduleId,
				resourceName: newSchedule?.name,
			});
			return newSchedule;
		}),

	update: protectedProcedure
		.input(updateScheduleSchema)
		.mutation(async ({ input, ctx }) => {
			const existingSchedule = await findScheduleById(input.scheduleId);
			const target = {
				scheduleType: existingSchedule.scheduleType,
				applicationId: existingSchedule.applicationId,
				composeId: existingSchedule.composeId,
				serverId: existingSchedule.serverId,
			};
			await assertHostScheduleAccess(
				ctx,
				existingSchedule.scheduleType,
				existingSchedule.serverId,
			);

			const serviceId = getScheduleServiceId(existingSchedule);
			if (serviceId) {
				await checkServicePermissionAndAccess(ctx, serviceId, {
					schedule: ["update"],
				});
			} else {
				await checkPermission(ctx, { schedule: ["update"] });
			}
			if (
				(Object.keys(target) as (keyof typeof target)[]).some(
					(key) =>
						input[key] !== undefined && (input[key] || null) !== target[key],
				)
			) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "The target of a schedule cannot be changed",
				});
			}
			const updatedSchedule = await updateSchedule({ ...input, ...target });

			if (updatedSchedule?.enabled) {
				removeScheduleJob(updatedSchedule.scheduleId);
				scheduleJob(updatedSchedule);
			} else {
				removeScheduleJob(updatedSchedule.scheduleId);
			}
			await audit(ctx, {
				action: "update",
				resourceType: "schedule",
				resourceId: updatedSchedule.scheduleId,
				resourceName: updatedSchedule.name,
			});
			return updatedSchedule;
		}),

	delete: protectedProcedure
		.input(z.object({ scheduleId: z.string() }))
		.mutation(async ({ input, ctx }) => {
			const scheduleItem = await findScheduleById(input.scheduleId);
			await assertHostScheduleAccess(
				ctx,
				scheduleItem.scheduleType,
				scheduleItem.serverId,
			);

			const serviceId = getScheduleServiceId(scheduleItem);
			if (serviceId) {
				await checkServicePermissionAndAccess(ctx, serviceId, {
					schedule: ["delete"],
				});
			} else {
				await checkPermission(ctx, { schedule: ["delete"] });
			}
			await deleteSchedule(input.scheduleId);

			removeScheduleJob(scheduleItem.scheduleId);
			await audit(ctx, {
				action: "delete",
				resourceType: "schedule",
				resourceId: scheduleItem.scheduleId,
				resourceName: scheduleItem.name,
			});
			return true;
		}),

	list: protectedProcedure
		.input(
			z.object({
				id: z.string(),
				scheduleType: z.enum([
					"application",
					"compose",
					"server",
					"kukernet-server",
				]),
			}),
		)
		.query(async ({ input, ctx }) => {
			if (
				input.scheduleType === "application" ||
				input.scheduleType === "compose"
			) {
				await checkServicePermissionAndAccess(ctx, input.id, {
					schedule: ["read"],
				});
			} else {
				await checkPermission(ctx, { schedule: ["read"] });

				if (input.scheduleType === "server") {
					const targetServer = await findServerById(input.id);
					if (
						targetServer.organizationId !== ctx.session.activeOrganizationId
					) {
						throw new TRPCError({
							code: "UNAUTHORIZED",
							message: "You don't have access to this server.",
						});
					}
				}

				const member = await findMemberByUserId(
					ctx.user.id,
					ctx.session.activeOrganizationId,
				);
				if (member.role !== "owner" && member.role !== "admin") {
					throw new TRPCError({
						code: "FORBIDDEN",
						message: "Only owners and admins can list host-level schedules.",
					});
				}
			}
			const where = {
				application: eq(schedules.applicationId, input.id),
				compose: eq(schedules.composeId, input.id),
				server: eq(schedules.serverId, input.id),
				"kukernet-server": eq(
					schedules.organizationId,
					ctx.session.activeOrganizationId,
				),
			};
			return db.query.schedules.findMany({
				where: where[input.scheduleType],
				orderBy: [asc(schedules.createdAt)],
				with: {
					application: {
						columns: {
							applicationId: true,
							appName: true,
							name: true,
							serverId: true,
						},
					},
					server: true,
					compose: {
						columns: {
							composeId: true,
							appName: true,
							name: true,
							serverId: true,
						},
					},
					deployments: {
						orderBy: [desc(deployments.createdAt)],
					},
				},
			});
		}),

	one: protectedProcedure
		.input(z.object({ scheduleId: z.string() }))
		.query(async ({ input, ctx }) => {
			const schedule = await findScheduleById(input.scheduleId);
			const serviceId = getScheduleServiceId(schedule);
			if (serviceId) {
				await checkServicePermissionAndAccess(ctx, serviceId, {
					schedule: ["read"],
				});
			} else {
				await checkPermission(ctx, { schedule: ["read"] });

				if (schedule.scheduleType === "server" && schedule.serverId) {
					const targetServer = await findServerById(schedule.serverId);
					if (
						targetServer.organizationId !== ctx.session.activeOrganizationId
					) {
						throw new TRPCError({
							code: "UNAUTHORIZED",
							message: "You don't have access to this schedule.",
						});
					}
				}
			}
			await assertHostScheduleAccess(
				ctx,
				schedule.scheduleType,
				schedule.serverId,
			);
			return schedule;
		}),

	runManually: protectedProcedure
		.input(z.object({ scheduleId: z.string().min(1) }))
		.mutation(async ({ input, ctx }) => {
			const scheduleItem = await findScheduleById(input.scheduleId);
			await assertHostScheduleAccess(
				ctx,
				scheduleItem.scheduleType,
				scheduleItem.serverId,
			);

			const serviceId = getScheduleServiceId(scheduleItem);
			if (serviceId) {
				await checkServicePermissionAndAccess(ctx, serviceId, {
					schedule: ["create"],
				});
			} else {
				await checkPermission(ctx, { schedule: ["create"] });
			}
			try {
				const deployment = await runCommand(input.scheduleId);
				await audit(ctx, {
					action: "run",
					resourceType: "schedule",
					resourceId: input.scheduleId,
				});
				return {
					status: deployment.status,
					deploymentId: deployment.deploymentId,
					logPath: deployment.logPath,
				};
			} catch (error) {
				throw new TRPCError({
					code: "INTERNAL_SERVER_ERROR",
					message:
						error instanceof Error ? error.message : "Error running schedule",
				});
			}
		}),
});
