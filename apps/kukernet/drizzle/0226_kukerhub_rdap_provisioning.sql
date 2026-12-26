ALTER TABLE "kukerhub_domain" ADD COLUMN "registrar" text;--> statement-breakpoint
ALTER TABLE "kukerhub_domain" ADD COLUMN "rdapStatus" text;--> statement-breakpoint
ALTER TABLE "kukerhub_domain" ADD COLUMN "lastCheckedAt" text;--> statement-breakpoint
ALTER TABLE "kukerhub_service" ADD COLUMN "provisionStatus" text DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE "kukerhub_service" ADD COLUMN "provisionRef" text;--> statement-breakpoint
ALTER TABLE "kukerhub_service" ADD COLUMN "provisionNote" text;--> statement-breakpoint
ALTER TABLE "kukerhub_service" ADD COLUMN "provisionedAt" text;