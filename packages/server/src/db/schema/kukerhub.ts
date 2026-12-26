import { integer, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";
import { nanoid } from "nanoid";
import { organization } from "./account";
import { encryptedText } from "./utils";

const id = () =>
	text("id")
		.notNull()
		.primaryKey()
		.$defaultFn(() => nanoid());
const org = () =>
	text("organizationId")
		.notNull()
		.references(() => organization.id, { onDelete: "cascade" });
const created = () =>
	text("createdAt")
		.notNull()
		.$defaultFn(() => new Date().toISOString());

export const kukerhubCustomers = pgTable("kukerhub_customer", {
	id: id(),
	organizationId: org(),
	name: text("name").notNull(),
	email: text("email").notNull(),
	phone: text("phone"),
	status: text("status").notNull().default("active"),
	notes: text("notes"),
	createdAt: created(),
});

export const kukerhubPlans = pgTable("kukerhub_plan", {
	id: id(),
	organizationId: org(),
	name: text("name").notNull(),
	priceRupiah: integer("priceRupiah").notNull().default(0),
	specs: text("specs"),
	bandwidthGb: integer("bandwidthGb").notNull().default(0),
	storageGb: integer("storageGb").notNull().default(0),
	cpuCores: integer("cpuCores").notNull().default(0),
	active: text("active").notNull().default("yes"),
	createdAt: created(),
});

export const kukerhubServices = pgTable("kukerhub_service", {
	id: id(),
	organizationId: org(),
	customerId: text("customerId")
		.notNull()
		.references(() => kukerhubCustomers.id, { onDelete: "cascade" }),
	planId: text("planId")
		.notNull()
		.references(() => kukerhubPlans.id, { onDelete: "restrict" }),
	label: text("label").notNull(),
	status: text("status").notNull().default("active"),
	startDate: text("startDate").notNull(),
	dueDate: text("dueDate").notNull(),
	notes: text("notes"),
	// Provisioning KukerNet: none | provisioned | suspended | terminated | error.
	// provisionRef adalah composeId KukerNet yang dikelola untuk layanan ini.
	provisionStatus: text("provisionStatus").notNull().default("none"),
	provisionRef: text("provisionRef"),
	provisionNote: text("provisionNote"),
	provisionedAt: text("provisionedAt"),
	createdAt: created(),
});

export const kukerhubDomains = pgTable("kukerhub_domain", {
	id: id(),
	organizationId: org(),
	serviceId: text("serviceId").references(() => kukerhubServices.id, {
		onDelete: "set null",
	}),
	domain: text("domain").notNull(),
	status: text("status").notNull().default("active"),
	expiresAt: text("expiresAt"),
	// Hasil cek RDAP terakhir (registrar asli dari registry, bukan pembelian).
	registrar: text("registrar"),
	rdapStatus: text("rdapStatus"),
	lastCheckedAt: text("lastCheckedAt"),
	createdAt: created(),
});

export const kukerhubInvoices = pgTable("kukerhub_invoice", {
	id: id(),
	organizationId: org(),
	serviceId: text("serviceId")
		.notNull()
		.references(() => kukerhubServices.id, { onDelete: "cascade" }),
	amountRupiah: integer("amountRupiah").notNull().default(0),
	status: text("status").notNull().default("unpaid"),
	dueDate: text("dueDate").notNull(),
	paidAt: text("paidAt"),
	notes: text("notes"),
	paymentOrderId: text("paymentOrderId"),
	paymentId: text("paymentId"),
	paymentStatus: text("paymentStatus"),
	paymentLinkUrl: text("paymentLinkUrl"),
	paymentQrPayload: text("paymentQrPayload"),
	paymentExpiresAt: text("paymentExpiresAt"),
	paymentEnvironment: text("paymentEnvironment"),
	createdAt: created(),
});

export const kukerhubPaymentEvents = pgTable(
	"kukerhub_payment_event",
	{
		id: id(),
		organizationId: text("organizationId").references(() => organization.id, {
			onDelete: "cascade",
		}),
		eventKey: text("eventKey").notNull(),
		eventType: text("eventType").notNull(),
		orderId: text("orderId"),
		paymentId: text("paymentId"),
		createdAt: created(),
	},
	(table) => [
		uniqueIndex("kukerhub_payment_event_eventKey_unique").on(table.eventKey),
	],
);

export const kukerhubMetering = pgTable("kukerhub_metering", {
	id: id(),
	organizationId: org(),
	serviceId: text("serviceId")
		.notNull()
		.references(() => kukerhubServices.id, { onDelete: "cascade" }),
	period: text("period").notNull(),
	bandwidthGb: integer("bandwidthGb").notNull().default(0),
	storageGb: integer("storageGb").notNull().default(0),
	cpuPercent: integer("cpuPercent").notNull().default(0),
	createdAt: created(),
});

export const kukerhubTickets = pgTable("kukerhub_ticket", {
	id: id(),
	organizationId: org(),
	customerId: text("customerId").references(() => kukerhubCustomers.id, {
		onDelete: "set null",
	}),
	subject: text("subject").notNull(),
	body: text("body"),
	status: text("status").notNull().default("open"),
	createdAt: created(),
});

// Log penyalahgunaan endpoint publik KukerHub (webhook, honeypot, rate limit).
// Tanpa organisasi karena penyerang belum tentu pelanggan; tanpa body/secret,
// hanya metadata serangan untuk observability di section Pengaturan.
export const kukerhubAbuseLogs = pgTable("kukerhub_abuse_log", {
	id: id(),
	kind: text("kind").notNull(),
	ip: text("ip"),
	path: text("path"),
	method: text("method"),
	userAgent: text("userAgent"),
	detail: text("detail"),
	createdAt: created(),
});

// Konfigurasi QRIS Sumopod per organisasi. Secret terenkripsi at-rest
// (AES-256-GCM pola encryptedText) dan tidak pernah dikembalikan ke client.
export const kukerhubPaymentConfig = pgTable(
	"kukerhub_payment_config",
	{
		id: id(),
		organizationId: org(),
		environment: text("environment").notNull().default("sandbox"),
		apiKey: encryptedText("apiKey"),
		webhookSigningSecret: encryptedText("webhookSigningSecret"),
		createdAt: created(),
		updatedAt: text("updatedAt")
			.notNull()
			.$defaultFn(() => new Date().toISOString()),
	},
	(table) => [
		uniqueIndex("kukerhub_payment_config_organizationId_unique").on(
			table.organizationId,
		),
	],
);
