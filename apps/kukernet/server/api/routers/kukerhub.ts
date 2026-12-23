import { TRPCError } from "@trpc/server";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/server/db";
import {
	kukerhubCustomers,
	kukerhubDomains,
	kukerhubInvoices,
	kukerhubMetering,
	kukerhubPaymentConfig,
	kukerhubPlans,
	kukerhubServices,
	kukerhubTickets,
} from "@/server/db/schema";
import {
	createSumopodPayment,
	getSumopodPaymentConfig,
} from "@/server/utils/sumopod-payment";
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
	summary: ownerProcedure.query(async ({ ctx }) => {
		const payment = await getSumopodPaymentConfig(
			ctx.session.activeOrganizationId,
		);
		return {
			module: "kukerhub" as const,
			status: "local" as const,
			sections,
			paymenterConfigured: Boolean(process.env.PAYMENTER_BASE_URL),
			sumopodQrisConfigured: payment.configured,
			// Info konfigurasi pembayaran non-secret saja.
			payment: {
				environment: payment.environment,
				configured: payment.configured,
				baseUrlHost: payment.baseUrlHost,
				webhookSecretConfigured: payment.webhookSecretConfigured,
				webhookTokenConfigured: payment.webhookTokenConfigured,
				source: payment.source,
				apiKeyMasked: payment.apiKeyMasked,
				webhookSecretMasked: payment.webhookSecretMasked,
			},
			providerConfigured: Boolean(process.env.KUKERHUB_PROVIDER_URL),
			registrarConfigured: Boolean(process.env.KUKERHUB_REGISTRAR_URL),
		};
	}),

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

	invoiceCreateQris: ownerProcedure
		.input(idInput)
		.mutation(async ({ input, ctx }) => {
			const org = ctx.session.activeOrganizationId;
			const [invoice] = await db
				.select()
				.from(kukerhubInvoices)
				.where(
					and(
						eq(kukerhubInvoices.id, input.id),
						eq(kukerhubInvoices.organizationId, org),
					),
				);
			if (!invoice) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Tagihan tidak ditemukan.",
				});
			}
			if (invoice.status === "paid") {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "Tagihan sudah lunas.",
				});
			}
			const config = await getSumopodPaymentConfig(org);
			const base = {
				environment: config.environment,
				paymentOrderId: invoice.paymentOrderId,
				paymentStatus: invoice.paymentStatus,
				paymentLinkUrl: invoice.paymentLinkUrl,
				paymentQrPayload: invoice.paymentQrPayload,
				paymentExpiresAt: invoice.paymentExpiresAt,
				paymentEnvironment: invoice.paymentEnvironment,
			};
			if (!config.configured) {
				return {
					...base,
					configured: false as const,
					reused: false,
					error: null,
					message:
						"QRIS Sumopod belum dikonfigurasi: isi kunci di section Pengaturan KukerHub.",
				};
			}
			// Pakai ulang payment pending yang belum kedaluwarsa agar klik
			// berulang tidak membuat order baru di Sumopod.
			const notExpired =
				!invoice.paymentExpiresAt ||
				new Date(invoice.paymentExpiresAt).getTime() > Date.now();
			if (
				invoice.paymentOrderId &&
				invoice.paymentStatus === "pending" &&
				invoice.paymentLinkUrl &&
				notExpired
			) {
				return {
					...base,
					configured: true as const,
					reused: true,
					error: null,
					message: "Payment QRIS yang masih pending dipakai ulang.",
				};
			}
			const orderId = `kukerhub-${invoice.id}-${Date.now()}`;
			let created: Awaited<ReturnType<typeof createSumopodPayment>>;
			try {
				created = await createSumopodPayment({
					orderId,
					amountRupiah: invoice.amountRupiah,
					organizationId: org,
				});
			} catch (error) {
				return {
					...base,
					configured: true as const,
					reused: false,
					error:
						error instanceof Error
							? error.message
							: "Pembuatan QRIS Sumopod gagal.",
					message: null,
				};
			}
			const [row] = await db
				.update(kukerhubInvoices)
				.set({
					paymentOrderId: orderId,
					paymentId: created.paymentId,
					paymentStatus: created.status,
					paymentLinkUrl: created.paymentLinkUrl,
					paymentQrPayload: created.qrPayload,
					paymentExpiresAt: created.expiresAt,
					paymentEnvironment: config.environment,
				})
				.where(
					and(
						eq(kukerhubInvoices.id, invoice.id),
						eq(kukerhubInvoices.organizationId, org),
					),
				)
				.returning();
			return {
				configured: true as const,
				reused: false,
				error: null,
				message: null,
				environment: config.environment,
				paymentOrderId: row?.paymentOrderId ?? orderId,
				paymentStatus: row?.paymentStatus ?? created.status,
				paymentLinkUrl: row?.paymentLinkUrl ?? created.paymentLinkUrl,
				paymentQrPayload: row?.paymentQrPayload ?? created.qrPayload,
				paymentExpiresAt: row?.paymentExpiresAt ?? created.expiresAt,
				paymentEnvironment: row?.paymentEnvironment ?? config.environment,
			};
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

	paymentConfigSave: ownerProcedure
		.input(
			z.object({
				environment: z.enum(["sandbox", "live"]),
				apiKey: z.string().trim().max(500).optional(),
				webhookSigningSecret: z.string().trim().max(500).optional(),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			const org = ctx.session.activeOrganizationId;
			const [existing] = await db
				.select()
				.from(kukerhubPaymentConfig)
				.where(eq(kukerhubPaymentConfig.organizationId, org))
				.limit(1);
			const values = {
				environment: input.environment,
				// Kosong = pertahankan nilai lama, tidak pernah ditampilkan lagi.
				apiKey: input.apiKey ? input.apiKey : (existing?.apiKey ?? null),
				webhookSigningSecret: input.webhookSigningSecret
					? input.webhookSigningSecret
					: (existing?.webhookSigningSecret ?? null),
				updatedAt: new Date().toISOString(),
			};
			if (existing) {
				await db
					.update(kukerhubPaymentConfig)
					.set(values)
					.where(eq(kukerhubPaymentConfig.id, existing.id));
			} else {
				await db
					.insert(kukerhubPaymentConfig)
					.values({ organizationId: org, ...values });
			}
			const payment = await getSumopodPaymentConfig(org);
			return {
				environment: payment.environment,
				configured: payment.configured,
				webhookSecretConfigured: payment.webhookSecretConfigured,
				source: payment.source,
				apiKeyMasked: payment.apiKeyMasked,
				webhookSecretMasked: payment.webhookSecretMasked,
			};
		}),
	paymentConfigDelete: ownerProcedure.mutation(async ({ ctx }) => {
		await db
			.delete(kukerhubPaymentConfig)
			.where(
				eq(
					kukerhubPaymentConfig.organizationId,
					ctx.session.activeOrganizationId,
				),
			);
		return { deleted: true as const };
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
