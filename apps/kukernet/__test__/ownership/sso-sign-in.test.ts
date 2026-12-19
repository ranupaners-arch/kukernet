import { describe, expect, it, vi } from "vitest";

vi.mock("@kukernet/server/db", () => ({ db: { query: {} } }));

vi.mock("@kukernet/server/services/admin", () => ({
	invalidateTrustedOriginsCache: vi.fn(),
}));

vi.mock("@kukernet/server/lib/auth", () => ({
	auth: {},
	validateRequest: vi.fn(),
}));

const { ssoRouter } = await import("@/server/api/routers/sso");

const caller = ssoRouter.createCaller(
	{} as Parameters<typeof ssoRouter.createCaller>[0],
);

describe("sso.showSignInWithSSO", () => {
	it("always shows SSO sign-in", async () => {
		await expect(caller.showSignInWithSSO()).resolves.toBe(true);
	});
});
