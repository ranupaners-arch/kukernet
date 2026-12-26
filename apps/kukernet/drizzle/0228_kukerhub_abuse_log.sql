CREATE TABLE "kukerhub_abuse_log" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"ip" text,
	"path" text,
	"method" text,
	"userAgent" text,
	"detail" text,
	"createdAt" text NOT NULL
);
