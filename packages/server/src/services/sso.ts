import { db } from "@kukernet/server/db";
import { organization } from "@kukernet/server/db/schema";
import { eq } from "drizzle-orm";

/** Every registered provider across organizations (config blobs included). */
export const getSSOProviders = () =>
	db.query.ssoProvider.findMany({
		columns: {
			id: true,
			providerId: true,
			issuer: true,
			domain: true,
			oidcConfig: true,
			samlConfig: true,
		},
	});

/** Converts a Node-style request into Headers, leaving out `host`. */
export const requestToHeaders = (req: {
	headers?: Record<string, string | string[] | undefined>;
}): Headers => {
	const out = new Headers();
	for (const [name, raw] of Object.entries(req?.headers ?? {})) {
		if (raw === undefined || name.toLowerCase() === "host") continue;
		out.set(name, Array.isArray(raw) ? raw.join(", ") : raw);
	}
	return out;
};

/** Trims whitespace and trailing slashes: "https://a.com/ " -> "https://a.com". */
export const normalizeTrustedOrigin = (value: string): string =>
	value.trim().replace(/\/+$/, "");

export const getOrganizationOwnerId = async (organizationId: string) => {
	const row = await db.query.organization.findFirst({
		where: eq(organization.id, organizationId),
		columns: { ownerId: true },
	});
	return row ? row.ownerId : null;
};
