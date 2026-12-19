import { deployAgent, findAgentSettings } from "@kukernet/server";
import { apiUpdateWebServerMonitoring } from "@/server/db/schema";
import { adminProcedure, createTRPCRouter } from "../trpc";

export const adminRouter = createTRPCRouter({
	setupMonitoring: adminProcedure
		.input(apiUpdateWebServerMonitoring)
		.mutation(async ({ input }) => {
			await deployAgent(null, input?.agentConfig);
			return true;
		}),
	getAgentSettings: adminProcedure.query(async () => {
		return findAgentSettings(null);
	}),
});
