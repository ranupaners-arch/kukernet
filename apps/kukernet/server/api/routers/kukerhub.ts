import { TRPCError } from "@trpc/server";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/server/db";
import {
	kukerhubAbuseLogs,
	kukerhubCustomers,
	kukerhubDomains,
	kukerhubInvoices,
	kukerhubMetering,
	kukerhubPaymentConfig,
	kukerhubPlans,
	kukerhubServices,
	kukerhubTickets,
} from "@/server/db/schema";
import { logAbuse, rateLimitAllow } from "@/server/utils/kukerhub-abuse";
import { summarizeServiceMetering } from "@/server/utils/kukerhub-metering";
import {
	kukernetComposeAdapter,
	provisioningStatus,
} from "@/server/utils/kukerhub-provisioning";
import { checkDomainAvailability } from "@/server/utils/kukerhub-rdap";
import {
	adapterRequest,
	KukerKeyAdapterError,
} from "@/server/utils/kukerkey-admin";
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

// Akun dashboard pelanggan KukerHub (hub.kukerjain.dev) hidup di adapter
// foundation yang sama dengan KukerKey: pengaturan, metode login, sesi,
// passkey, dan toggle kebijakan dibaca/diatur dari sini.
export interface KukerHubAuthPolicy {
	google_login: boolean;
	passkey_login: boolean;
	mfa_required: boolean;
	registration: boolean;
	notifications: boolean;
}
export interface KukerHubAccount {
	id: string;
	name: string;
	email: string;
	created_at: string;
	email_verified: boolean;
	disabled: boolean;
	has_password: boolean;
	google_linked: boolean;
	mfa_enabled: boolean;
	passkeys: Array<{
		id: string;
		name: string;
		created_at: string;
		last_used_at: string | null;
		backed_up: boolean;
	}>;
	policy: KukerHubAuthPolicy;
	policy_overrides: Partial<KukerHubAuthPolicy>;
	notifications: {
		low_balance_alert: boolean;
		low_balance_threshold_nano: number | null;
	};
	sessions_active: number;
	services: number;
	balance_rupiah: number;
	last_event: { action: string; actor: string; created_at: string } | null;
}
export interface KukerHubAccountsResult {
	items: KukerHubAccount[];
	deleted: Array<{
		user_id: string;
		email: string;
		name: string;
		deleted_at: string;
	}>;
	policy: KukerHubAuthPolicy;
	google_configured: boolean;
}
export interface KukerHubAccountDetail {
	account: KukerHubAccount;
	sessions: Array<{ id: string; created_at: string; expires_at: string }>;
	events: Array<{
		id: string;
		action: string;
		actor: string;
		detail: Record<string, unknown>;
		created_at: string;
	}>;
}

async function adapterCall<T>(
	ctx: { session: { activeOrganizationId: string }; user: { email: string } },
	method: string,
	path: string,
	body?: unknown,
): Promise<T> {
	try {
		return await adapterRequest<T>(
			ctx.session.activeOrganizationId,
			ctx.user.email,
			method,
			path,
			body,
		);
	} catch (error) {
		if (error instanceof KukerKeyAdapterError) {
			throw new TRPCError({
				code: error.status === 404 ? "NOT_FOUND" : "INTERNAL_SERVER_ERROR",
				message: error.message,
			});
		}
		throw error;
	}
}

const policyInput = z.object({
	google_login: z.boolean().optional(),
	passkey_login: z.boolean().optional(),
	mfa_required: z.boolean().optional(),
	registration: z.boolean().optional(),
	notifications: z.boolean().optional(),
});
const overrideInput = z.object({
	google_login: z.boolean().nullable().optional(),
	passkey_login: z.boolean().nullable().optional(),
	mfa_required: z.boolean().nullable().optional(),
	notifications: z.boolean().nullable().optional(),
});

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
			// Cek domain RDAP jalan tanpa akun registrar; pembelian belum tersambung.
			rdapCheckConnected: true,
			domainPurchaseConnected: false,
			provisioning: {
				adapter: kukernetComposeAdapter.name,
				...provisioningStatus(kukernetComposeAdapter),
				health: await kukernetComposeAdapter.health(),
			},
		};
	}),

	dashboard: ownerProcedure.query(async ({ ctx }) => {
		const org = ctx.session.activeOrganizationId;
		const [
			customers,
			plans,
			services,
			domains,
			invoices,
			metering,
			tickets,
			abuseLogs,
		] = await Promise.all([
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
			// Observability serangan endpoint publik, terbaru dulu.
			db
				.select()
				.from(kukerhubAbuseLogs)
				.orderBy(desc(kukerhubAbuseLogs.createdAt))
				.limit(50),
		]);
		const month = new Date().toISOString().slice(0, 7);
		return {
			customers,
			plans,
			services,
			domains,
			invoices,
			metering,
			// Agregasi kolektor: total per periode + status kuota vs paket.
			meteringSummary: services.map((service) =>
				summarizeServiceMetering(
					service.id,
					metering,
					plans.find((p) => p.id === service.planId) ?? null,
				),
			),
			tickets,
			abuseLogs,
			abuseCounts: abuseLogs.reduce<Record<string, number>>((acc, log) => {
				acc[log.kind] = (acc[log.kind] ?? 0) + 1;
				return acc;
			}, {}),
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

	// --- CRUD pelengkap: edit/hapus yang sebelumnya belum ada ---

	customerDelete: ownerProcedure
		.input(idInput)
		.mutation(async ({ input, ctx }) => {
			const org = ctx.session.activeOrganizationId;
			const services = await db
				.select({ id: kukerhubServices.id })
				.from(kukerhubServices)
				.where(
					and(
						eq(kukerhubServices.customerId, input.id),
						eq(kukerhubServices.organizationId, org),
					),
				)
				.limit(1);
			if (services.length > 0) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message:
						"Pelanggan masih punya layanan. Hapus atau pindahkan layanannya dulu, atau nonaktifkan pelanggan ini.",
				});
			}
			await db
				.delete(kukerhubCustomers)
				.where(
					and(
						eq(kukerhubCustomers.id, input.id),
						eq(kukerhubCustomers.organizationId, org),
					),
				);
			return { deleted: true as const };
		}),

	planDelete: ownerProcedure.input(idInput).mutation(async ({ input, ctx }) => {
		const org = ctx.session.activeOrganizationId;
		const services = await db
			.select({ id: kukerhubServices.id })
			.from(kukerhubServices)
			.where(
				and(
					eq(kukerhubServices.planId, input.id),
					eq(kukerhubServices.organizationId, org),
				),
			)
			.limit(1);
		if (services.length > 0) {
			throw new TRPCError({
				code: "BAD_REQUEST",
				message:
					"Paket masih dipakai layanan. Nonaktifkan paket ini saja, atau pindahkan layanannya dulu.",
			});
		}
		await db
			.delete(kukerhubPlans)
			.where(
				and(
					eq(kukerhubPlans.id, input.id),
					eq(kukerhubPlans.organizationId, org),
				),
			);
		return { deleted: true as const };
	}),

	serviceUpdate: ownerProcedure
		.input(
			z.object({
				id: z.string().min(1),
				customerId: z.string().min(1),
				planId: z.string().min(1),
				label: z.string().min(1),
				startDate: dateStr,
				dueDate: dateStr,
				notes: z.string().optional(),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			const { id, ...rest } = input;
			const [row] = await db
				.update(kukerhubServices)
				.set({ ...rest, notes: rest.notes ?? null })
				.where(
					and(
						eq(kukerhubServices.id, id),
						eq(
							kukerhubServices.organizationId,
							ctx.session.activeOrganizationId,
						),
					),
				)
				.returning();
			if (!row)
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Layanan tidak ditemukan.",
				});
			return row;
		}),
	serviceDelete: ownerProcedure
		.input(idInput)
		.mutation(async ({ input, ctx }) => {
			const org = ctx.session.activeOrganizationId;
			const [service] = await db
				.select()
				.from(kukerhubServices)
				.where(
					and(
						eq(kukerhubServices.id, input.id),
						eq(kukerhubServices.organizationId, org),
					),
				);
			if (!service)
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Layanan tidak ditemukan.",
				});
			if (service.provisionRef && service.provisionStatus !== "terminated") {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message:
						"Layanan masih ter-provisioning. Terminate dulu container-nya, baru hapus catatan layanan.",
				});
			}
			await db
				.delete(kukerhubServices)
				.where(
					and(
						eq(kukerhubServices.id, input.id),
						eq(kukerhubServices.organizationId, org),
					),
				);
			return { deleted: true as const };
		}),

	domainUpdate: ownerProcedure
		.input(
			z.object({
				id: z.string().min(1),
				domain: z.string().min(3),
				serviceId: z.string().optional(),
				expiresAt: dateStr.optional(),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			const [row] = await db
				.update(kukerhubDomains)
				.set({
					domain: input.domain.trim().toLowerCase(),
					serviceId: input.serviceId || null,
					expiresAt: input.expiresAt ?? null,
				})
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
			if (!row)
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Domain tidak ditemukan.",
				});
			return row;
		}),
	domainDelete: ownerProcedure
		.input(idInput)
		.mutation(async ({ input, ctx }) => {
			await db
				.delete(kukerhubDomains)
				.where(
					and(
						eq(kukerhubDomains.id, input.id),
						eq(
							kukerhubDomains.organizationId,
							ctx.session.activeOrganizationId,
						),
					),
				);
			return { deleted: true as const };
		}),

	// Cek ketersediaan domain lewat RDAP registry asli (server-side).
	// Pembelian belum tersambung: hasil cek tidak pernah menjanjikan order.
	domainCheck: ownerProcedure
		.input(z.object({ domain: z.string().min(3).max(253) }))
		.mutation(async ({ input, ctx }) => {
			// RDAP registry tidak boleh dibanjiri dari akun ini: 30 cek/menit.
			if (!rateLimitAllow(`domaincheck:${ctx.user.id}`, 30, 60_000)) {
				await logAbuse({
					kind: "domain_check_rate_limited",
					detail: `cek domain melebihi 30/menit: ${input.domain.slice(0, 100)}`,
				});
				throw new TRPCError({
					code: "TOO_MANY_REQUESTS",
					message: "Terlalu banyak cek domain. Tunggu semenit lalu coba lagi.",
				});
			}
			try {
				return await checkDomainAvailability(input.domain);
			} catch (error) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: error instanceof Error ? error.message : "Cek RDAP gagal.",
				});
			}
		}),
	domainCheckSaved: ownerProcedure
		.input(idInput)
		.mutation(async ({ input, ctx }) => {
			const org = ctx.session.activeOrganizationId;
			const [saved] = await db
				.select()
				.from(kukerhubDomains)
				.where(
					and(
						eq(kukerhubDomains.id, input.id),
						eq(kukerhubDomains.organizationId, org),
					),
				);
			if (!saved)
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Domain tidak ditemukan.",
				});
			let result: Awaited<ReturnType<typeof checkDomainAvailability>>;
			try {
				result = await checkDomainAvailability(saved.domain);
			} catch (error) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: error instanceof Error ? error.message : "Cek RDAP gagal.",
				});
			}
			const [row] = await db
				.update(kukerhubDomains)
				.set({
					registrar: result.registrar,
					rdapStatus: result.status.join(", ") || null,
					lastCheckedAt: result.checkedAt,
					expiresAt:
						saved.expiresAt ??
						(result.expiresAt ? result.expiresAt.slice(0, 10) : null),
				})
				.where(
					and(
						eq(kukerhubDomains.id, input.id),
						eq(kukerhubDomains.organizationId, org),
					),
				)
				.returning();
			return { result, domain: row };
		}),

	invoiceUpdate: ownerProcedure
		.input(
			z.object({
				id: z.string().min(1),
				amountRupiah: z.number().int().min(0),
				dueDate: dateStr,
				notes: z.string().optional(),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			const org = ctx.session.activeOrganizationId;
			const [existing] = await db
				.select()
				.from(kukerhubInvoices)
				.where(
					and(
						eq(kukerhubInvoices.id, input.id),
						eq(kukerhubInvoices.organizationId, org),
					),
				);
			if (!existing)
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Tagihan tidak ditemukan.",
				});
			if (existing.status === "paid") {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message:
						"Tagihan sudah lunas, tidak bisa diubah. Batalkan lunas dulu bila memang salah catat.",
				});
			}
			const [row] = await db
				.update(kukerhubInvoices)
				.set({
					amountRupiah: input.amountRupiah,
					dueDate: input.dueDate,
					notes: input.notes ?? null,
				})
				.where(
					and(
						eq(kukerhubInvoices.id, input.id),
						eq(kukerhubInvoices.organizationId, org),
					),
				)
				.returning();
			return row;
		}),
	invoiceDelete: ownerProcedure
		.input(idInput)
		.mutation(async ({ input, ctx }) => {
			const org = ctx.session.activeOrganizationId;
			const [existing] = await db
				.select()
				.from(kukerhubInvoices)
				.where(
					and(
						eq(kukerhubInvoices.id, input.id),
						eq(kukerhubInvoices.organizationId, org),
					),
				);
			if (!existing)
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Tagihan tidak ditemukan.",
				});
			if (existing.status === "paid") {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "Tagihan lunas tidak bisa dihapus, itu catatan pendapatan.",
				});
			}
			await db
				.delete(kukerhubInvoices)
				.where(
					and(
						eq(kukerhubInvoices.id, input.id),
						eq(kukerhubInvoices.organizationId, org),
					),
				);
			return { deleted: true as const };
		}),

	meteringUpdate: ownerProcedure
		.input(
			z.object({
				id: z.string().min(1),
				period: z.string().regex(/^\d{4}-\d{2}$/),
				bandwidthGb: z.number().int().min(0),
				storageGb: z.number().int().min(0),
				cpuPercent: z.number().int().min(0).max(1000),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			const { id, ...rest } = input;
			const [row] = await db
				.update(kukerhubMetering)
				.set(rest)
				.where(
					and(
						eq(kukerhubMetering.id, id),
						eq(
							kukerhubMetering.organizationId,
							ctx.session.activeOrganizationId,
						),
					),
				)
				.returning();
			if (!row)
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Catatan pemakaian tidak ditemukan.",
				});
			return row;
		}),
	meteringDelete: ownerProcedure
		.input(idInput)
		.mutation(async ({ input, ctx }) => {
			await db
				.delete(kukerhubMetering)
				.where(
					and(
						eq(kukerhubMetering.id, input.id),
						eq(
							kukerhubMetering.organizationId,
							ctx.session.activeOrganizationId,
						),
					),
				);
			return { deleted: true as const };
		}),

	ticketUpdate: ownerProcedure
		.input(
			z.object({
				id: z.string().min(1),
				subject: z.string().min(1),
				body: z.string().optional(),
				customerId: z.string().optional(),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			const [row] = await db
				.update(kukerhubTickets)
				.set({
					subject: input.subject,
					body: input.body ?? null,
					customerId: input.customerId || null,
				})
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
			if (!row)
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Tiket tidak ditemukan.",
				});
			return row;
		}),
	ticketDelete: ownerProcedure
		.input(idInput)
		.mutation(async ({ input, ctx }) => {
			await db
				.delete(kukerhubTickets)
				.where(
					and(
						eq(kukerhubTickets.id, input.id),
						eq(
							kukerhubTickets.organizationId,
							ctx.session.activeOrganizationId,
						),
					),
				);
			return { deleted: true as const };
		}),

	// --- Provisioning: container KukerNet untuk layanan KukerHub ---

	serviceProvision: ownerProcedure
		.input(
			idInput.extend({
				action: z.enum(["create", "suspend", "unsuspend", "terminate"]),
				image: z.string().max(200).optional(),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			const org = ctx.session.activeOrganizationId;
			const [service] = await db
				.select()
				.from(kukerhubServices)
				.where(
					and(
						eq(kukerhubServices.id, input.id),
						eq(kukerhubServices.organizationId, org),
					),
				);
			if (!service)
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Layanan tidak ditemukan.",
				});
			const save = async (values: {
				provisionStatus: string;
				provisionRef?: string | null;
				provisionNote: string;
				provisionedAt?: string | null;
				status?: string;
			}) => {
				const [row] = await db
					.update(kukerhubServices)
					.set(values)
					.where(
						and(
							eq(kukerhubServices.id, input.id),
							eq(kukerhubServices.organizationId, org),
						),
					)
					.returning();
				return row;
			};
			try {
				if (input.action === "create") {
					if (
						service.provisionRef &&
						service.provisionStatus !== "terminated"
					) {
						throw new TRPCError({
							code: "BAD_REQUEST",
							message:
								"Layanan sudah ter-provisioning. Terminate dulu bila mau membuat ulang.",
						});
					}
					const result = await kukernetComposeAdapter.create({
						organizationId: org,
						userId: ctx.user.id,
						serviceId: service.id,
						label: service.label,
						image: input.image,
					});
					const row = await save({
						provisionStatus: "provisioned",
						provisionRef: result.ref,
						provisionNote: result.note,
						provisionedAt: new Date().toISOString(),
						status: "active",
					});
					return { ok: true as const, service: row, note: result.note };
				}
				if (!service.provisionRef) {
					throw new TRPCError({
						code: "BAD_REQUEST",
						message: "Layanan belum ter-provisioning, buat container-nya dulu.",
					});
				}
				if (input.action === "suspend") {
					const result = await kukernetComposeAdapter.suspend(
						service.provisionRef,
					);
					const row = await save({
						provisionStatus: "suspended",
						provisionNote: result.note,
						status: "suspended",
					});
					return { ok: true as const, service: row, note: result.note };
				}
				if (input.action === "unsuspend") {
					const result = await kukernetComposeAdapter.unsuspend(
						service.provisionRef,
					);
					const row = await save({
						provisionStatus: "provisioned",
						provisionNote: result.note,
						status: "active",
					});
					return { ok: true as const, service: row, note: result.note };
				}
				const result = await kukernetComposeAdapter.terminate(
					service.provisionRef,
				);
				const row = await save({
					provisionStatus: "terminated",
					provisionRef: null,
					provisionNote: result.note,
					status: "stopped",
				});
				return { ok: true as const, service: row, note: result.note };
			} catch (error) {
				if (error instanceof TRPCError) throw error;
				const note =
					error instanceof Error ? error.message : "Provisioning gagal.";
				const ref =
					(error as { ref?: string } | null)?.ref ?? service.provisionRef;
				const row = await save({
					provisionStatus: "error",
					provisionRef: ref,
					provisionNote: note,
					...(input.action === "create"
						? { provisionedAt: new Date().toISOString() }
						: {}),
				});
				return { ok: false as const, service: row, note };
			}
		}),

	accounts: ownerProcedure.query(async ({ ctx }) =>
		adapterCall<KukerHubAccountsResult>(
			ctx,
			"GET",
			"/api/admin/kukerhub/accounts",
		),
	),

	accountDetail: ownerProcedure
		.input(idInput)
		.query(async ({ ctx, input }) =>
			adapterCall<KukerHubAccountDetail>(
				ctx,
				"GET",
				`/api/admin/kukerhub/accounts/${input.id}`,
			),
		),

	policyUpdate: ownerProcedure
		.input(policyInput)
		.mutation(async ({ ctx, input }) =>
			adapterCall<{ policy: KukerHubAuthPolicy; google_configured: boolean }>(
				ctx,
				"PUT",
				"/api/admin/kukerhub/policy",
				input,
			),
		),

	accountPolicyUpdate: ownerProcedure
		.input(z.object({ id: z.string().min(1), overrides: overrideInput }))
		.mutation(async ({ ctx, input }) =>
			adapterCall<KukerHubAccountDetail>(
				ctx,
				"PUT",
				`/api/admin/kukerhub/accounts/${input.id}/policy`,
				input.overrides,
			),
		),

	accountSessionRevoke: ownerProcedure
		.input(z.object({ id: z.string().min(1), sessionId: z.string().min(1) }))
		.mutation(async ({ ctx, input }) =>
			adapterCall<KukerHubAccountDetail>(
				ctx,
				"POST",
				`/api/admin/kukerhub/accounts/${input.id}/sessions/${input.sessionId}/revoke`,
				{},
			),
		),

	accountSessionsRevokeAll: ownerProcedure
		.input(idInput)
		.mutation(async ({ ctx, input }) =>
			adapterCall<KukerHubAccountDetail>(
				ctx,
				"POST",
				`/api/admin/kukerhub/accounts/${input.id}/sessions/revoke-all`,
				{},
			),
		),

	accountStatus: ownerProcedure
		.input(z.object({ id: z.string().min(1), disabled: z.boolean() }))
		.mutation(async ({ ctx, input }) =>
			adapterCall<KukerHubAccountDetail>(
				ctx,
				"POST",
				`/api/admin/kukerhub/accounts/${input.id}/status`,
				{ disabled: input.disabled },
			),
		),

	accountMfaReset: ownerProcedure
		.input(idInput)
		.mutation(async ({ ctx, input }) =>
			adapterCall<KukerHubAccountDetail>(
				ctx,
				"POST",
				`/api/admin/kukerhub/accounts/${input.id}/mfa/reset`,
				{},
			),
		),

	accountPasskeyRemove: ownerProcedure
		.input(z.object({ id: z.string().min(1), passkeyId: z.string().min(1) }))
		.mutation(async ({ ctx, input }) =>
			adapterCall<KukerHubAccountDetail>(
				ctx,
				"POST",
				`/api/admin/kukerhub/accounts/${input.id}/passkeys/${encodeURIComponent(input.passkeyId)}/remove`,
				{},
			),
		),
});
