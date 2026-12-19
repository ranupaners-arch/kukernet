import {
	emptyBrandingConfig,
	getBrandingConfig,
	getPublicWhitelabelingConfig,
	saveBrandingConfig,
} from "@kukernet/server";
import { TRPCError } from "@trpc/server";
import { apiUpdateWhitelabeling } from "@/server/db/schema";
import {
	adminProcedure,
	createTRPCRouter,
	protectedProcedure,
	publicProcedure,
} from "../trpc";

/** Saves branding and drops the cached document shell (server.ts) so pages pick it up. */
const applyBranding = async (
	config: Parameters<typeof saveBrandingConfig>[0],
) => {
	await saveBrandingConfig(config);
	globalThis.__SETTINGS_CACHE = null;
};

/** Branding is instance-wide, so only the owner may change it. */
const ownerProcedure = adminProcedure.use(({ ctx, next }) => {
	if (ctx.user.role !== "owner") {
		throw new TRPCError({
			code: "FORBIDDEN",
			message: "Only the owner can change branding",
		});
	}
	return next();
});

export const whitelabelingRouter = createTRPCRouter({
	get: protectedProcedure.query(() => getBrandingConfig()),

	update: ownerProcedure
		.input(apiUpdateWhitelabeling)
		.mutation(async ({ input }) => {
			await applyBranding(input.whitelabelingConfig);
			return { success: true };
		}),

	reset: ownerProcedure.mutation(async () => {
		await applyBranding(emptyBrandingConfig());
		return { success: true };
	}),

	/** For pages shown before sign-in (login, register, error). */
	getPublic: publicProcedure.query(() => getPublicWhitelabelingConfig()),
});
