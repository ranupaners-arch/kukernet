import { createTRPCRouter, ownerProcedure } from "../trpc";

const sections = [
	"ringkasan",
	"user",
	"model-provider",
	"harga",
	"pembayaran",
	"paket-kuota",
	"usage-margin",
	"support",
	"pengaturan",
] as const;

export const kukerkeyRouter = createTRPCRouter({
	summary: ownerProcedure.query(() => ({
		module: "kukerkey" as const,
		status: "foundation" as const,
		sections,
		adapterConfigured: Boolean(process.env.KUKERKEY_ADAPTER_URL),
		axonhubConfigured: Boolean(process.env.AXONHUB_BASE_URL),
		sumopodQrisConfigured: Boolean(process.env.SUMOPOD_PAYMENT_API_KEY),
	})),
});
