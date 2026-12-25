CREATE TABLE "kukerkey_admin_config" (
	"id" text PRIMARY KEY NOT NULL,
	"organizationId" text NOT NULL,
	"adminApiKey" text,
	"createdAt" text NOT NULL,
	"updatedAt" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "kukerkey_admin_config" ADD CONSTRAINT "kukerkey_admin_config_organizationId_organization_id_fk" FOREIGN KEY ("organizationId") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "kukerkey_admin_config_organizationId_unique" ON "kukerkey_admin_config" USING btree ("organizationId");