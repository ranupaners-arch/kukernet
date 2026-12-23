CREATE TABLE "kukerhub_payment_event" (
	"id" text PRIMARY KEY NOT NULL,
	"organizationId" text,
	"eventKey" text NOT NULL,
	"eventType" text NOT NULL,
	"orderId" text,
	"paymentId" text,
	"createdAt" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "kukerhub_invoice" ADD COLUMN "paymentOrderId" text;--> statement-breakpoint
ALTER TABLE "kukerhub_invoice" ADD COLUMN "paymentId" text;--> statement-breakpoint
ALTER TABLE "kukerhub_invoice" ADD COLUMN "paymentStatus" text;--> statement-breakpoint
ALTER TABLE "kukerhub_invoice" ADD COLUMN "paymentLinkUrl" text;--> statement-breakpoint
ALTER TABLE "kukerhub_invoice" ADD COLUMN "paymentQrPayload" text;--> statement-breakpoint
ALTER TABLE "kukerhub_invoice" ADD COLUMN "paymentExpiresAt" text;--> statement-breakpoint
ALTER TABLE "kukerhub_invoice" ADD COLUMN "paymentEnvironment" text;--> statement-breakpoint
ALTER TABLE "kukerhub_payment_event" ADD CONSTRAINT "kukerhub_payment_event_organizationId_organization_id_fk" FOREIGN KEY ("organizationId") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "kukerhub_payment_event_eventKey_unique" ON "kukerhub_payment_event" USING btree ("eventKey");