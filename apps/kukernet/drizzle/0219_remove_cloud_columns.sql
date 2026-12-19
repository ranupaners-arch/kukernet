DROP TABLE "cloud_server" CASCADE;--> statement-breakpoint
ALTER TABLE "user" DROP COLUMN "stripeCustomerId";--> statement-breakpoint
ALTER TABLE "user" DROP COLUMN "stripeSubscriptionId";--> statement-breakpoint
ALTER TABLE "user" DROP COLUMN "serversQuantity";--> statement-breakpoint
ALTER TABLE "user" DROP COLUMN "sendInvoiceNotifications";--> statement-breakpoint
ALTER TABLE "user" DROP COLUMN "isEnterpriseCloud";--> statement-breakpoint
ALTER TABLE "user" DROP COLUMN "onboardingStep";--> statement-breakpoint
ALTER TABLE "user" DROP COLUMN "onboardingReturnEmails";--> statement-breakpoint
ALTER TABLE "user" DROP COLUMN "serverSetupFailedEmailAt";--> statement-breakpoint
ALTER TABLE "user" DROP COLUMN "serverConnectFailure";--> statement-breakpoint
ALTER TABLE "user" DROP COLUMN "lastSessionAt";--> statement-breakpoint
ALTER TABLE "user" DROP COLUMN "deactivatedAt";--> statement-breakpoint
DROP TYPE "public"."cloudServerStatus";