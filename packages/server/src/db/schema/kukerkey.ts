import { pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";
import { nanoid } from "nanoid";
import { organization } from "./account";
import { encryptedText } from "./utils";

// Konfigurasi KukerKey per organisasi. Sumber utama adalah adapter router
// sendiri (URL + token admin adapter); adminApiKey adalah kunci Admin API
// SumoRouter legacy yang hanya dipakai baca-saja selama masa pindah.
// Semua kunci terenkripsi at-rest (AES-256-GCM pola encryptedText) dan tidak
// pernah dikembalikan ke client.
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
		adapterUrl: text("adapterUrl"),
		adapterToken: encryptedText("adapterToken"),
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
