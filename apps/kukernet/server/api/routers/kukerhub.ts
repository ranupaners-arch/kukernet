import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/server/db";
import {
	kukerhubCustomers,
	kukerhubDomains,
	kukerhubInvoices,
	kukerhubMetering,
	kukerhubPlans,
	kukerhubServices,
	kukerhubTickets,
} from "@/server/db/schema";
import { createTRPCRouter, ownerProcedure } from "../trpc";

const sections = [
	"ringkasan",
	"pelanggan",
	"paket",
	"layanan",
	"domain",
	"tagihan",
	"kuota-metering",
	"support",
	"pengaturan",
] as const;

const idInput = z.object({ id: z.string().min(1) });
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const kukerhubRouter = createTRPCRouter({
	summary: ownerProcedure.query(() => ({
		module: "kukerhub" as const,
		status: "local" as const,
		sections,
		paymenterConfigured: Boolean(process.env.PAYMENTER_BASE_URL),
		sumopodQrisConfigured: Boolean(process.env.SUMOPOD_PAYMENT_API_KEY),
		providerConfigured: Boolean(process.env.KUKERHUB_PROVIDER_URL),
		registrarConfigured: Boolean(process.env.KUKERHUB_REGISTRAR_URL),
	})),

	dashboard: ownerProcedure.query(async ({ ctx }) => {
		const org = ctx.session.activeOrganizationId;
		const [customers, plans, services, domains, invoices, metering, tickets] =
			await Promise.all([
				db
					.select()
					.from(kukerhubCustomers)
					.where(eq(kukerhubCustomers.organizationId, org))
					.orderBy(desc(kukerhubCustomers.createdAt)),
				db
					.select()
					.from(kukerhubPlans)
					.where(eq(kukerhubPlans.organizationId, org))
					.orderBy(desc(kukerhubPlans.createdAt)),
				db
					.select()
					.from(kukerhubServices)
					.where(eq(kukerhubServices.organizationId, org))
					.orderBy(desc(kukerhubServices.createdAt)),
				db
					.select()
					.from(kukerhubDomains)
					.where(eq(kukerhubDomains.organizationId, org))
					.orderBy(desc(kukerhubDomains.createdAt)),
				db
					.select()
					.from(kukerhubInvoices)
					.where(eq(kukerhubInvoices.organizationId, org))
					.orderBy(desc(kukerhubInvoices.createdAt)),
				db
					.select()
					.from(kukerhubMetering)
					.where(eq(kukerhubMetering.organizationId, org))
					.orderBy(desc(kukerhubMetering.createdAt)),
				db
					.select()
					.from(kukerhubTickets)
					.where(eq(kukerhubTickets.organizationId, org))
					.orderBy(desc(kukerhubTickets.createdAt)),
			]);
		const month = new Date().toISOString().slice(0, 7);
		return {
			customers,
			plans,
			services,
			domains,
			invoices,
			metering,
			tickets,
			stats: {
				customers: customers.filter((c) => c.status === "active").length,
				activeServices: services.filter((s) => s.status === "active").length,
				unpaidInvoices: invoices.filter((i) => i.status !== "paid").length,
				unpaidAmount: invoices
					.filter((i) => i.status !== "paid")
					.reduce((a, i) => a + i.amountRupiah, 0),
				revenueThisMonth: invoices
					.filter(
						(i) => i.status === "paid" && (i.paidAt ?? "").startsWith(month),
					)
					.reduce((a, i) => a + i.amountRupiah, 0),
				openTickets: tickets.filter((t) => t.status !== "closed").length,
			},
		};
	}),

	customerCreate: ownerProcedure
		.input(
			z.object({
				name: z.string().min(1),
				email: z.string().email(),
				phone: z.string().optional(),
				notes: z.string().optional(),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			const [row] = await db
				.insert(kukerhubCustomers)
				.values({
					organizationId: ctx.session.activeOrganizationId,
					...input,
				})
				.returning();
			return row;
		}),
	customerUpdate: ownerProcedure
		.input(
			z.object({
				id: z.string().min(1),
				name: z.string().min(1),
				email: z.string().email(),
				phone: z.string().optional(),
				notes: z.string().optional(),
				status: z.enum(["active", "inactive"]),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			const { id, ...rest } = input;
			const [row] = await db
				.update(kukerhubCustomers)
				.set(rest)
				.where(
					and(
						eq(kukerhubCustomers.id, id),
						eq(
							kukerhubCustomers.organizationId,
							ctx.session.activeOrganizationId,
						),
					),
				)
				.returning();
			return row;
		}),

	planCreate: ownerProcedure
		.input(
			z.object({
				name: z.string().min(1),
				priceRupiah: z.number().int().min(0),
				specs: z.string().optional(),
				bandwidthGb: z.number().int().min(0),
				storageGb: z.number().int().min(0),
				cpuCores: z.number().int().min(0),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			const [row] = await db
				.insert(kukerhubPlans)
				.values({
					organizationId: ctx.session.activeOrganizationId,
					...input,
				})
				.returning();
			return row;
		}),
	planUpdate: ownerProcedure
		.input(
			z.object({
				id: z.string().min(1),
				name: z.string().min(1),
				priceRupiah: z.number().int().min(0),
				specs: z.string().optional(),
				bandwidthGb: z.number().int().min(0),
				storageGb: z.number().int().min(0),
				cpuCores: z.number().int().min(0),
				active: z.enum(["yes", "no"]),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			const { id, ...rest } = input;
			const [row] = await db
				.update(kukerhubPlans)
				.set(rest)
				.where(
					and(
						eq(kukerhubPlans.id, id),
						eq(kukerhubPlans.organizationId, ctx.session.activeOrganizationId),
					),
				)
				.returning();
			return row;
		}),

	serviceCreate: ownerProcedure
		.input(
			z.object({
				customerId: z.string().min(1),
				planId: z.string().min(1),
				label: z.string().min(1),
				startDate: dateStr,
				dueDate: dateStr,
				notes: z.string().optional(),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			const [row] = await db
				.insert(kukerhubServices)
				.values({
					organizationId: ctx.session.activeOrganizationId,
					...input,
				})
				.returning();
			return row;
		}),
	serviceStatus: ownerProcedure
		.input(
			idInput.extend({
				status: z.enum(["active", "suspended", "stopped"]),
				dueDate: dateStr.optional(),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			const [row] = await db
				.update(kukerhubServices)
				.set({
					status: input.status,
					...(input.dueDate ? { dueDate: input.dueDate } : {}),
				})
				.where(
					and(
						eq(kukerhubServices.id, input.id),
						eq(
							kukerhubServices.organizationId,
							ctx.session.activeOrganizationId,
						),
					),
				)
				.returning();
			return row;
		}),

	domainCreate: ownerProcedure
		.input(
			z.object({
				domain: z.string().min(3),
				serviceId: z.string().optional(),
				expiresAt: dateStr.optional(),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			const [row] = await db
				.insert(kukerhubDomains)
				.values({
					organizationId: ctx.session.activeOrganizationId,
					domain: input.domain.toLowerCase(),
					serviceId: input.serviceId || null,
					expiresAt: input.expiresAt ?? null,
				})
				.returning();
			return row;
		}),
	domainStatus: ownerProcedure
		.input(
			idInput.extend({
				status: z.enum(["active", "pending", "expired"]),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			const [row] = await db
				.update(kukerhubDomains)
				.set({ status: input.status })
				.where(
					and(
						eq(kukerhubDomains.id, input.id),
						eq(
							kukerhubDomains.organizationId,
							ctx.session.activeOrganizationId,
						),
					),
				)
				.returning();
			return row;
		}),

	invoiceCreate: ownerProcedure
		.input(
			z.object({
				serviceId: z.string().min(1),
				amountRupiah: z.number().int().min(0),
				dueDate: dateStr,
				notes: z.string().optional(),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			const [row] = await db
				.insert(kukerhubInvoices)
				.values({
					organizationId: ctx.session.activeOrganizationId,
					...input,
				})
				.returning();
			return row;
		}),
	invoiceStatus: ownerProcedure
		.input(
			idInput.extend({
				status: z.enum(["paid", "unpaid"]),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			const [row] = await db
				.update(kukerhubInvoices)
				.set({
					status: input.status,
					paidAt: input.status === "paid" ? new Date().toISOString() : null,
				})
				.where(
					and(
						eq(kukerhubInvoices.id, input.id),
						eq(
							kukerhubInvoices.organizationId,
							ctx.session.activeOrganizationId,
						),
					),
				)
				.returning();
			return row;
		}),

	meteringCreate: ownerProcedure
		.input(
			z.object({
				serviceId: z.string().min(1),
				period: z.string().regex(/^\d{4}-\d{2}$/),
				bandwidthGb: z.number().int().min(0),
				storageGb: z.number().int().min(0),
				cpuPercent: z.number().int().min(0).max(1000),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			const [row] = await db
				.insert(kukerhubMetering)
				.values({
					organizationId: ctx.session.activeOrganizationId,
					...input,
				})
				.returning();
			return row;
		}),

	ticketCreate: ownerProcedure
		.input(
			z.object({
				subject: z.string().min(1),
				body: z.string().optional(),
				customerId: z.string().optional(),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			const [row] = await db
				.insert(kukerhubTickets)
				.values({
					organizationId: ctx.session.activeOrganizationId,
					subject: input.subject,
					body: input.body ?? null,
					customerId: input.customerId || null,
				})
				.returning();
			return row;
		}),
	ticketStatus: ownerProcedure
		.input(
			idInput.extend({
				status: z.enum(["open", "answered", "closed"]),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			const [row] = await db
				.update(kukerhubTickets)
				.set({ status: input.status })
				.where(
					and(
						eq(kukerhubTickets.id, input.id),
						eq(
							kukerhubTickets.organizationId,
							ctx.session.activeOrganizationId,
						),
					),
				)
				.returning();
			return row;
		}),
});
