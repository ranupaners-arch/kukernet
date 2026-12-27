import { TRPCError } from "@trpc/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/server/db";
import { kukerhubAbuseLogs, kukerhubPaymentConfig } from "@/server/db/schema";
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
import { getSumopodPaymentConfig } from "@/server/utils/sumopod-payment";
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
		// Satu sumber: foundation (adapter). Tabel lokal KukerNet tidak lagi
		// dibaca untuk paket/layanan/domain/tagihan/kuota/support, jadi data
		// uji lokal lama tidak muncul dan harga mengikuti PLANS foundation.
		interface Overview {
			customers?: Array<Record<string, unknown>>;
			plans?: Array<Record<string, unknown>>;
			services?: Array<Record<string, unknown>>;
			domains?: Array<Record<string, unknown>>;
			invoices?: Array<Record<string, unknown>>;
			metering?: Array<Record<string, unknown>>;
			tickets?: Array<Record<string, unknown>>;
			stats?: Record<string, number>;
		}
		const [overview, abuseLogs] = await Promise.all([
			adapterCall<Overview>(ctx, "GET", "/api/admin/kukerhub/overview"),
			db
				.select()
				.from(kukerhubAbuseLogs)
				.orderBy(desc(kukerhubAbuseLogs.createdAt))
				.limit(50)
				.catch(() => []),
		]);
		const str = (v: unknown) => (typeof v === "string" ? v : "");
		const num = (v: unknown) => (typeof v === "number" ? v : 0);
		const org = ctx.session.activeOrganizationId;
		const customers = (overview.customers ?? []).map((c) => ({
			id: str(c.id),
			organizationId: org,
			name: str(c.name),
			email: str(c.email),
			phone: null as string | null,
			status: str(c.status) || "active",
			notes: null as string | null,
			createdAt: str(c.created_at),
		}));
		const plans = (overview.plans ?? []).map((pl) => ({
			id: str(pl.id),
			organizationId: org,
			name: str(pl.name),
			priceRupiah: num(pl.price_rupiah),
			specs: str(pl.specs) || null,
			bandwidthGb: num(pl.bandwidth_gb),
			storageGb: num(pl.storage_gb),
			cpuCores: num(pl.cpu_cores),
			active: pl.active === false ? "no" : "yes",
			createdAt: "",
		}));
		const services = (overview.services ?? []).map((sv) => {
			const plan = (sv.plan ?? {}) as Record<string, unknown>;
			return {
				id: str(sv.id),
				organizationId: org,
				customerId: str(sv.user_id),
				planId: str(plan.id),
				label: str(sv.label),
				status: str(sv.status),
				startDate: str(sv.created_at).slice(0, 10),
				dueDate: str(sv.due_date),
				notes:
					[str(sv.type), str(sv.email)].filter(Boolean).join(" · ") || null,
				provisionStatus: str(sv.provisioning_error)
					? "error"
					: str(sv.container_name)
						? str(sv.status) === "suspended"
							? "suspended"
							: "provisioned"
						: "none",
				provisionRef: str(sv.container_name) || null,
				provisionNote: str(sv.provisioning_error) || null,
				provisionedAt: null as string | null,
				createdAt: str(sv.created_at),
			};
		});
		const domains = (overview.domains ?? []).map((d) => ({
			id: str(d.id),
			organizationId: org,
			serviceId: str(d.service_id) || null,
			domain: str(d.domain),
			status: str(d.status),
			expiresAt: str(d.expires_at) || null,
			registrar: null as string | null,
			rdapStatus: null as string | null,
			lastCheckedAt: null as string | null,
			createdAt: str(d.created_at),
		}));
		const invoices = (overview.invoices ?? []).map((i) => ({
			id: str(i.id),
			organizationId: org,
			serviceId: str(i.service_id),
			amountRupiah: num(i.amount_rupiah),
			status: str(i.status),
			dueDate: str(i.due_date),
			paidAt: str(i.paid_at) || null,
			notes: str(i.notes) || null,
			customerEmail: str(i.email) || null,
			customerId: str(i.user_id) || null,
			paymentOrderId: str(i.payment_order_id) || null,
			paymentId: null as string | null,
			paymentStatus: str(i.payment_status) || null,
			paymentLinkUrl: str(i.payment_link_url) || null,
			paymentQrPayload: null as string | null,
			paymentExpiresAt: null as string | null,
			paymentEnvironment: str(i.payment_environment) || null,
			createdAt: str(i.created_at),
		}));
		const metering = (overview.metering ?? []).map((m) => ({
			id: str(m.id),
			organizationId: org,
			serviceId: str(m.service_id),
			period: str(m.period),
			bandwidthGb: num(m.bandwidth_gb),
			storageGb: num(m.storage_gb),
			cpuPercent: num(m.cpu_percent),
			createdAt: str(m.created_at),
		}));
		const tickets = (overview.tickets ?? []).map((t) => {
			const messages = (Array.isArray(t.messages) ? t.messages : []).map(
				(m) => {
					const row = (m ?? {}) as Record<string, unknown>;
					return {
						id: str(row.id),
						author: str(row.author),
						body: str(row.body),
						createdAt: str(row.created_at),
					};
				},
			);
			return {
				id: str(t.id),
				organizationId: org,
				customerId: str(t.user_id) || null,
				customerEmail: str(t.email) || null,
				subject: str(t.subject),
				body: messages.at(-1)?.body || null,
				messages,
				status: str(t.status),
				createdAt: str(t.created_at),
				updatedAt: str(t.updated_at),
			};
		});
		const stats = overview.stats ?? {};
		return {
			source: "foundation" as const,
			customers,
			plans,
			services,
			domains,
			invoices,
			metering,
			meteringSummary: services.map((service) =>
				summarizeServiceMetering(
					service.id,
					metering,
					plans.find((pl) => pl.id === service.planId) ?? null,
				),
			),
			tickets,
			abuseLogs,
			abuseCounts: abuseLogs.reduce<Record<string, number>>((acc, log) => {
				acc[log.kind] = (acc[log.kind] ?? 0) + 1;
				return acc;
			}, {}),
			stats: {
				customers: stats.customers ?? customers.length,
				activeServices: stats.active_services ?? 0,
				unpaidInvoices: stats.unpaid_invoices ?? 0,
				unpaidAmount: stats.unpaid_amount_rupiah ?? 0,
				revenueThisMonth: stats.revenue_this_month_rupiah ?? 0,
				openTickets: stats.open_tickets ?? 0,
			},
		};
	}),

	serviceStatus: ownerProcedure
		.input(
			idInput.extend({
				status: z.enum(["active", "suspended", "stopped"]),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			const action =
				input.status === "active"
					? "start"
					: input.status === "suspended"
						? "suspend"
						: "stop";
			return adapterCall(
				ctx,
				"POST",
				`/api/admin/kukerhub/services/${encodeURIComponent(input.id)}/actions`,
				{ action },
			);
		}),

	invoiceCreate: ownerProcedure
		.input(
			z.object({
				serviceId: z.string().min(1),
				months: z.number().int().min(1).max(24).optional(),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			return adapterCall(
				ctx,
				"POST",
				`/api/admin/kukerhub/services/${encodeURIComponent(input.serviceId)}/renewal-invoice`,
				{ months: input.months ?? 1 },
			);
		}),
	invoiceStatus: ownerProcedure
		.input(
			idInput.extend({
				status: z.literal("paid"),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			return adapterCall(
				ctx,
				"POST",
				`/api/admin/kukerhub/invoices/${encodeURIComponent(input.id)}/mark-paid`,
				{},
			);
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

	ticketStatus: ownerProcedure
		.input(
			idInput.extend({
				status: z.enum(["open", "answered", "closed"]),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			return adapterCall(
				ctx,
				"POST",
				`/api/admin/kukerhub/tickets/${encodeURIComponent(input.id)}/reply`,
				{ status: input.status },
			);
		}),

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
			const overview = await adapterCall<{
				domains?: Array<{ id: string; domain: string }>;
			}>(ctx, "GET", "/api/admin/kukerhub/overview");
			const saved = (overview.domains ?? []).find((d) => d.id === input.id);
			if (!saved)
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Domain tidak ditemukan di foundation.",
				});
			const result = await checkDomainAvailability(saved.domain);
			return { result, domain: saved };
		}),

	ticketUpdate: ownerProcedure
		.input(
			z.object({
				id: z.string().min(1),
				body: z.string().min(1),
				status: z.enum(["open", "answered", "closed"]).optional(),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			return adapterCall(
				ctx,
				"POST",
				`/api/admin/kukerhub/tickets/${encodeURIComponent(input.id)}/reply`,
				{ body: input.body, status: input.status },
			);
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
			const action =
				input.action === "create"
					? "start"
					: input.action === "unsuspend"
						? "start"
						: input.action;
			const result = await adapterCall<Record<string, unknown>>(
				ctx,
				"POST",
				`/api/admin/kukerhub/services/${encodeURIComponent(input.id)}/actions`,
				{ action },
			);
			return {
				ok: true as const,
				service: result,
				note: String(result.message ?? "Aksi layanan foundation dijalankan."),
			};
		}),

	meteringCollect: ownerProcedure.mutation(async ({ ctx }) =>
		adapterCall(ctx, "POST", "/api/admin/kukerhub/metering/collect", {}),
	),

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
