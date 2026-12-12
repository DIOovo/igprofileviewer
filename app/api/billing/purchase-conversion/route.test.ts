import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ user: vi.fn(), db: vi.fn(), ensure: vi.fn(), claim: vi.fn(), query: vi.fn() }));
vi.mock("@/lib/auth/server", () => ({ getCurrentUser: mocks.user }));
vi.mock("@/lib/db", () => ({ createDatabaseFromEnv: mocks.db }));
vi.mock("@/lib/db/entitlements", () => ({ ensureAppUser: mocks.ensure }));
vi.mock("@/lib/billing/purchase-conversion", async (original) => ({
  ...await original<typeof import("@/lib/billing/purchase-conversion")>(), claimPurchaseConversion: mocks.claim,
}));
import { POST } from "./route";
const intentId = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
function request(provider = "dodo", origin = "https://scaninsta.com", intent = intentId) {
  return new Request("https://scaninsta.com/api/billing/purchase-conversion", {
    method: "POST", headers: { origin, "Content-Type": "application/json" },
    body: JSON.stringify({ provider, intentId: intent, accountId: "untrusted-client" }),
  });
}
beforeEach(() => {
  vi.clearAllMocks();
  mocks.user.mockResolvedValue({ providerUserId: "trusted-session", email: null });
  mocks.db.mockReturnValue({ query: mocks.query });
  mocks.query.mockResolvedValue([{ analytics_internal: false }]);
  mocks.ensure.mockResolvedValue("trusted-account");
  mocks.claim.mockResolvedValue({ state: "ready", sku: "pro_monthly" });
});
describe("purchase conversion permission", () => {
  it.each(["dodo", "waffo"])("uses only the verified session's account and safe props: %s", async (provider) => {
    const response = await POST(request(provider));
    expect(mocks.claim).toHaveBeenCalledWith({ query: mocks.query }, provider, "trusted-account", intentId);
    expect(await response.json()).toEqual({ state: "ready", props: { provider, plan: "pro", billing: "monthly" } });
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
  it("rejects anonymous requests", async () => {
    mocks.user.mockResolvedValue(null);
    expect((await POST(request())).status).toBe(401);
    expect(mocks.claim).not.toHaveBeenCalled();
  });
  it("leaves the analytics receipt unclaimed for a marked internal account", async () => {
    mocks.query.mockResolvedValue([{ analytics_internal: true }]);
    expect(await (await POST(request())).json()).toEqual({ state: "excluded" });
    expect(mocks.claim).not.toHaveBeenCalled();
  });
  it("rejects CSRF, unsupported providers and invalid intents", async () => {
    expect((await POST(request("dodo", "https://evil.example"))).status).toBe(403);
    expect((await POST(request("other"))).status).toBe(400);
    expect((await POST(request("waffo", "https://scaninsta.com", "invalid"))).status).toBe(400);
    expect(mocks.claim).not.toHaveBeenCalled();
  });
  it.each(["pending", "already_claimed"])("never returns event props for %s", async (state) => {
    mocks.claim.mockResolvedValue({ state });
    expect(await (await POST(request())).json()).toEqual({ state });
  });
});
