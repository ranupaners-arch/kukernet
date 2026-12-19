ALTER TYPE "public"."scheduleType" RENAME VALUE 'dokploy-server' TO 'kukernet-server';--> statement-breakpoint
ALTER TABLE "notification" RENAME COLUMN "dokployRestart" TO "kukernetRestart";--> statement-breakpoint
ALTER TABLE "notification" RENAME COLUMN "dokployBackup" TO "kukernetBackup";--> statement-breakpoint
ALTER TABLE "application" RENAME COLUMN "detachDokployNetwork" TO "detachKukernetNetwork";--> statement-breakpoint
ALTER TABLE "libsql" RENAME COLUMN "detachDokployNetwork" TO "detachKukernetNetwork";--> statement-breakpoint
ALTER TABLE "mariadb" RENAME COLUMN "detachDokployNetwork" TO "detachKukernetNetwork";--> statement-breakpoint
ALTER TABLE "mongo" RENAME COLUMN "detachDokployNetwork" TO "detachKukernetNetwork";--> statement-breakpoint
ALTER TABLE "mysql" RENAME COLUMN "detachDokployNetwork" TO "detachKukernetNetwork";--> statement-breakpoint
ALTER TABLE "postgres" RENAME COLUMN "detachDokployNetwork" TO "detachKukernetNetwork";--> statement-breakpoint
ALTER TABLE "redis" RENAME COLUMN "detachDokployNetwork" TO "detachKukernetNetwork";--> statement-breakpoint
UPDATE "compose" SET "serviceNetworks" = (
	SELECT COALESCE(jsonb_agg(
		CASE WHEN jsonb_typeof(t.e) = 'object' THEN
			(t.e - 'detachDokployNetwork' - 'attachDokployNetwork')
			|| CASE WHEN t.e ? 'detachDokployNetwork' THEN jsonb_build_object('detachKukernetNetwork', t.e -> 'detachDokployNetwork') ELSE '{}'::jsonb END
			|| CASE WHEN t.e ? 'attachDokployNetwork' THEN jsonb_build_object('attachKukernetNetwork', t.e -> 'attachDokployNetwork') ELSE '{}'::jsonb END
		ELSE t.e END
		ORDER BY t.ord), '[]'::jsonb)
	FROM jsonb_array_elements("compose"."serviceNetworks") WITH ORDINALITY AS t(e, ord)
)
WHERE jsonb_typeof("serviceNetworks") = 'array' AND "serviceNetworks"::text LIKE '%DokployNetwork%';
