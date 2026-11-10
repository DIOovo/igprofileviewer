import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ user: vi.fn(), db: vi.fn(), ensure: vi.fn(), query: vi.fn() }));
vi.mock("@/lib/auth/server", () => ({ getCurrentUser: mocks.user }));
vi.mock("@/lib/db", () => ({ createDatabaseFromEnv: mocks.db }));
vi.mock("@/lib/db/entitlements", () => ({ ensureAppUser: mocks.ensure }));
import { GET } from "./route";
const intent = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
beforeEach(() => {
  vi.resetAllMocks();
  mocks.user.mockResolvedValue({ providerUserId: "auth_verified" });
  mocks.db.mockReturnValue({ query: mocks.query });
  mocks.ensure.mockResolvedValue("server-account-id");
});
afterEach(() => vi.unstubAllEnvs());
describe("Dodo status ownership", () => {
  it("requires login", async () => {
    mocks.user.mockResolvedValue(null);
    expect((await GET(new Request(`https://example.test/status?intentId=${intent}`))).status).toBe(401);
    expect(mocks.query).not.toHaveBeenCalled();
  });
  it("uses only the server account and ignores redirect success/payment identifiers", async () => {
    mocks.query.mockResolvedValue([{ confirmed: false }]);
    const result = await GET(new Request(`https://example.test/status?intentId=${intent}&status=succeeded&accountId=victim&payment_id=pay_other`));
    expect(await result.json()).toEqual({ confirmed: false });
    expect(mocks.query.mock.calls[0][1]).toEqual(["server-account-id", intent]);
    expect(result.headers.get("Cache-Control")).toBe("no-store");
  });
  it("confirms only a persisted fulfillment", async () => {
    mocks.query.mockResolvedValue([{ confirmed: true }]);
    expect(await (await GET(new Request(`https://example.test/status?intentId=${intent}`))).json()).toEqual({ confirmed: true });
  });
});
