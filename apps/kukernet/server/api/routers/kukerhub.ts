import { createTRPCRouter, ownerProcedure } from "../trpc";

const sections = [
	"ringkasan",
	"pelanggan",
	"paket",
	"layanan",
	"domain",
	"tagihan",
	"kuota-metering",
	"support",
	"pengaturan",
] as const;

export const kukerhubRouter = createTRPCRouter({
	summary: ownerProcedure.query(() => ({
		module: "kukerhub" as const,
		status: "foundation" as const,
		sections,
		paymenterConfigured: Boolean(process.env.PAYMENTER_BASE_URL),
		sumopodQrisConfigured: Boolean(process.env.SUMOPOD_PAYMENT_API_KEY),
	})),
});
