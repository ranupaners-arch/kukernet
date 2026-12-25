import { pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";
import { nanoid } from "nanoid";
import { organization } from "./account";
import { encryptedText } from "./utils";

// Konfigurasi Admin API KukerKey per organisasi. Kunci terenkripsi at-rest
// (AES-256-GCM pola encryptedText) dan tidak pernah dikembalikan ke client.
export const kukerkeyAdminConfig = pgTable(
	"kukerkey_admin_config",
	{
		id: text("id")
			.notNull()
			.primaryKey()
			.$defaultFn(() => nanoid()),
		organizationId: text("organizationId")
			.notNull()
			.references(() => organization.id, { onDelete: "cascade" }),
		adminApiKey: encryptedText("adminApiKey"),
		createdAt: text("createdAt")
			.notNull()
			.$defaultFn(() => new Date().toISOString()),
		updatedAt: text("updatedAt")
			.notNull()
			.$defaultFn(() => new Date().toISOString()),
	},
	(table) => [
		uniqueIndex("kukerkey_admin_config_organizationId_unique").on(
			table.organizationId,
		),
	],
);
