CREATE TABLE "kukerhub_payment_config" (
	"id" text PRIMARY KEY NOT NULL,
	"organizationId" text NOT NULL,
	"environment" text DEFAULT 'sandbox' NOT NULL,
	"apiKey" text,
	"webhookSigningSecret" text,
	"createdAt" text NOT NULL,
	"updatedAt" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "kukerhub_payment_config" ADD CONSTRAINT "kukerhub_payment_config_organizationId_organization_id_fk" FOREIGN KEY ("organizationId") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "kukerhub_payment_config_organizationId_unique" ON "kukerhub_payment_config" USING btree ("organizationId");