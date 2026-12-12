import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ getSession: vi.fn(), db: vi.fn(), ensure: vi.fn(), event: vi.fn(), query: vi.fn() }));
vi.mock("@/lib/auth/server", () => ({ getNeonAuth: () => ({ getSession: mocks.getSession }) }));
vi.mock("@/lib/db", () => ({ createDatabaseFromEnv: mocks.db }));
vi.mock("@/lib/db/entitlements", () => ({ ensureAppUser: mocks.ensure }));
vi.mock("@/lib/pvuv/server", async (original) => ({ ...await original<typeof import("@/lib/pvuv/server")>(), pvuvEvent: mocks.event }));
import { POST } from "./route";
const createdAt = new Date();
const accountId = "11111111-2222-4333-8444-555555555555";
function request(origin = "https://scaninsta.com", cookie = "_pv_id=visitor123") {
  return new Request("https://scaninsta.com/api/analytics/identity", { method: "POST", headers: { origin, cookie } });
}
beforeEach(() => {
  vi.clearAllMocks(); vi.stubEnv("PVUV_TRACKING_SINCE", new Date(Date.now() - 60000).toISOString());
  mocks.getSession.mockResolvedValue({ data: { user: { id: "provider-user", email: "customer@example.com", createdAt } } });
  mocks.db.mockReturnValue({ query: mocks.query }); mocks.ensure.mockResolvedValue(accountId); mocks.event.mockResolvedValue(true);
  mocks.query.mockResolvedValue([{ analytics_internal: false }]);
});
afterEach(() => vi.unstubAllEnvs());
describe("verified analytics identity", () => {
  it("rejects foreign origins and unauthenticated callers", async () => {
    expect((await POST(request("https://other.example"))).status).toBe(403);
    expect(mocks.getSession).not.toHaveBeenCalled();
    mocks.getSession.mockResolvedValue({ data: null });
    expect((await POST(request())).status).toBe(401); expect(mocks.ensure).not.toHaveBeenCalled();
  });
  it("links the internal billing account to the visitor, not to an email or provider id", async () => {
    const response = await POST(request());
    expect(await response.json()).toEqual({ userId: accountId, excluded: false });
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(mocks.event).toHaveBeenCalledWith(expect.objectContaining({ name: "signup", user_id: accountId, visitor_id: "visitor123", ts: createdAt.getTime() }));
    expect(JSON.stringify(mocks.event.mock.calls)).not.toContain("customer@example.com");
  });
  it("does not turn a returning account into a signup", async () => {
    mocks.getSession.mockResolvedValue({ data: { user: { id: "provider-user", email: "customer@example.com", createdAt: new Date("2020-01-01") } } });
    await POST(request());
    expect(mocks.event).toHaveBeenCalledTimes(1);
    expect(mocks.event).toHaveBeenCalledWith(expect.objectContaining({ name: "authenticated" }));
  });
  it("suppresses admin/test identity before any custom analytics or database mutation", async () => {
    vi.stubEnv("ADMIN_EMAILS", "customer@example.com");
    expect(await (await POST(request())).json()).toEqual({ excluded: true });
    expect(mocks.ensure).not.toHaveBeenCalled(); expect(mocks.event).not.toHaveBeenCalled();
  });
  it("suppresses a marked account and an opted-out browser", async () => {
    expect(await (await POST(request(undefined, "scaninsta_internal_analytics=1"))).json()).toEqual({ excluded: true });
    expect(mocks.getSession).not.toHaveBeenCalled();
    mocks.query.mockResolvedValue([{ analytics_internal: true }]);
    expect(await (await POST(request())).json()).toEqual({ excluded: true });
    expect(mocks.event).not.toHaveBeenCalled();
  });
  it("keeps identity mapping failures out of the login flow", async () => {
    mocks.ensure.mockRejectedValue(Error("database unavailable"));
    expect((await POST(request())).status).toBe(503);
    expect(mocks.event).not.toHaveBeenCalled();
  });
});
