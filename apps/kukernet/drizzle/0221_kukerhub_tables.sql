CREATE TABLE "kukerhub_customer" (
	"id" text PRIMARY KEY NOT NULL,
	"organizationId" text NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"phone" text,
	"status" text DEFAULT 'active' NOT NULL,
	"notes" text,
	"createdAt" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "kukerhub_domain" (
	"id" text PRIMARY KEY NOT NULL,
	"organizationId" text NOT NULL,
	"serviceId" text,
	"domain" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"expiresAt" text,
	"createdAt" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "kukerhub_invoice" (
	"id" text PRIMARY KEY NOT NULL,
	"organizationId" text NOT NULL,
	"serviceId" text NOT NULL,
	"amountRupiah" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'unpaid' NOT NULL,
	"dueDate" text NOT NULL,
	"paidAt" text,
	"notes" text,
	"createdAt" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "kukerhub_metering" (
	"id" text PRIMARY KEY NOT NULL,
	"organizationId" text NOT NULL,
	"serviceId" text NOT NULL,
	"period" text NOT NULL,
	"bandwidthGb" integer DEFAULT 0 NOT NULL,
	"storageGb" integer DEFAULT 0 NOT NULL,
	"cpuPercent" integer DEFAULT 0 NOT NULL,
	"createdAt" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "kukerhub_plan" (
	"id" text PRIMARY KEY NOT NULL,
	"organizationId" text NOT NULL,
	"name" text NOT NULL,
	"priceRupiah" integer DEFAULT 0 NOT NULL,
	"specs" text,
	"bandwidthGb" integer DEFAULT 0 NOT NULL,
	"storageGb" integer DEFAULT 0 NOT NULL,
	"cpuCores" integer DEFAULT 0 NOT NULL,
	"active" text DEFAULT 'yes' NOT NULL,
	"createdAt" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "kukerhub_service" (
	"id" text PRIMARY KEY NOT NULL,
	"organizationId" text NOT NULL,
	"customerId" text NOT NULL,
	"planId" text NOT NULL,
	"label" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"startDate" text NOT NULL,
	"dueDate" text NOT NULL,
	"notes" text,
	"createdAt" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "kukerhub_ticket" (
	"id" text PRIMARY KEY NOT NULL,
	"organizationId" text NOT NULL,
	"customerId" text,
	"subject" text NOT NULL,
	"body" text,
	"status" text DEFAULT 'open' NOT NULL,
	"createdAt" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "kukerhub_customer" ADD CONSTRAINT "kukerhub_customer_organizationId_organization_id_fk" FOREIGN KEY ("organizationId") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kukerhub_domain" ADD CONSTRAINT "kukerhub_domain_organizationId_organization_id_fk" FOREIGN KEY ("organizationId") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kukerhub_domain" ADD CONSTRAINT "kukerhub_domain_serviceId_kukerhub_service_id_fk" FOREIGN KEY ("serviceId") REFERENCES "public"."kukerhub_service"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kukerhub_invoice" ADD CONSTRAINT "kukerhub_invoice_organizationId_organization_id_fk" FOREIGN KEY ("organizationId") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kukerhub_invoice" ADD CONSTRAINT "kukerhub_invoice_serviceId_kukerhub_service_id_fk" FOREIGN KEY ("serviceId") REFERENCES "public"."kukerhub_service"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kukerhub_metering" ADD CONSTRAINT "kukerhub_metering_organizationId_organization_id_fk" FOREIGN KEY ("organizationId") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kukerhub_metering" ADD CONSTRAINT "kukerhub_metering_serviceId_kukerhub_service_id_fk" FOREIGN KEY ("serviceId") REFERENCES "public"."kukerhub_service"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kukerhub_plan" ADD CONSTRAINT "kukerhub_plan_organizationId_organization_id_fk" FOREIGN KEY ("organizationId") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kukerhub_service" ADD CONSTRAINT "kukerhub_service_organizationId_organization_id_fk" FOREIGN KEY ("organizationId") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kukerhub_service" ADD CONSTRAINT "kukerhub_service_customerId_kukerhub_customer_id_fk" FOREIGN KEY ("customerId") REFERENCES "public"."kukerhub_customer"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kukerhub_service" ADD CONSTRAINT "kukerhub_service_planId_kukerhub_plan_id_fk" FOREIGN KEY ("planId") REFERENCES "public"."kukerhub_plan"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kukerhub_ticket" ADD CONSTRAINT "kukerhub_ticket_organizationId_organization_id_fk" FOREIGN KEY ("organizationId") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kukerhub_ticket" ADD CONSTRAINT "kukerhub_ticket_customerId_kukerhub_customer_id_fk" FOREIGN KEY ("customerId") REFERENCES "public"."kukerhub_customer"("id") ON DELETE set null ON UPDATE no action;