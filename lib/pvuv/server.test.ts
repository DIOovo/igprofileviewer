import { afterEach, describe, expect, it, vi } from "vitest";
import { eventId, excludedUser, pvuvEvent, visitorId } from "./server";
import { majorAmount, reportVerifiedPayment, reportWaffoPayment } from "@/lib/billing/pvuv";

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
function enable() { vi.stubEnv("PVUV_SITE", "Nii4tPaP"); vi.stubEnv("PVUV_INGEST_TOKEN", "test-only"); vi.stubEnv("VERCEL_ENV", "production"); }
describe("server-side conversion delivery", () => {
  it("uses currency precision, not a hardcoded division by 100", () => {
    expect(majorAmount(1299, "USD")).toBe(12.99);
    expect(majorAmount(1299, "JPY")).toBe(1299);
    expect(majorAmount(1299, "KWD")).toBe(1.299);
    expect(majorAmount(0, "USD")).toBeUndefined();
  });
  it("excludes administrators and testing identities", () => {
    vi.stubEnv("ADMIN_EMAILS", "owner@example.com"); vi.stubEnv("WAFFO_PASS_TEST_USER_IDS", "test-user");
    expect(excludedUser("OWNER@example.com")).toBe(true);
    expect(excludedUser("e2e+one@example.com")).toBe(true);
    expect(excludedUser(null, "test-user")).toBe(true);
    expect(excludedUser("customer@example.com")).toBe(false);
  });
  it("retries the same event id and never throws into billing", async () => {
    enable(); const fetcher = vi.fn().mockRejectedValueOnce(Error("network")).mockResolvedValueOnce(Response.json({ duplicate: 1 }));
    vi.stubGlobal("fetch", fetcher);
    const event = { name: "purchase", id: eventId("payment", "dodo", "pay1"), user_id: "account", revenue: 9, currency: "USD" };
    expect(await pvuvEvent(event)).toBe(true);
    expect(fetcher.mock.calls[0][1].body).toBe(fetcher.mock.calls[1][1].body);
    fetcher.mockRejectedValue(Error("network"));
    expect(await pvuvEvent(event)).toBe(false);
  });
  it("skips preview, missing credentials and malformed visitor cookies", async () => {
    enable(); vi.stubEnv("VERCEL_ENV", "preview"); const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
    expect(await pvuvEvent({ name: "purchase", id: "id", user_id: "a" })).toBe(false);
    expect(fetcher).not.toHaveBeenCalled();
    expect(visitorId(new Request("https://scaninsta.com", { headers: { cookie: "_pv_id=visitor123; other=x" } }))).toBe("visitor123");
    expect(visitorId(new Request("https://scaninsta.com", { headers: { cookie: "_pv_id=bad%20id" } }))).toBeUndefined();
  });
  it("uses payment identity rather than webhook delivery identity; excludes internal purchases", async () => {
    enable(); const fetcher = vi.fn().mockImplementation(() => Promise.resolve(Response.json({ accepted: 1 })));
    vi.stubGlobal("fetch", fetcher);
    const db = { query: vi.fn().mockResolvedValue([{ email: "customer@example.com", auth_provider_user_id: "auth1" }]) };
    const payment = { provider: "dodo" as const, accountId: "account", paymentId: "pay1", sku: "credits_1000", amount: 9, currency: "USD" };
    await reportVerifiedPayment(db, payment); await reportVerifiedPayment(db, payment);
    expect(fetcher.mock.calls[0][1].body).toBe(fetcher.mock.calls[1][1].body);
    expect(JSON.stringify(fetcher.mock.calls)).not.toContain("customer@example.com");
    db.query.mockResolvedValue([{ email: "e2e+one@example.com", auth_provider_user_id: "auth1" }]);
    await reportVerifiedPayment(db, payment); expect(fetcher).toHaveBeenCalledTimes(2);
    db.query.mockResolvedValue([{ email: "customer@example.com", auth_provider_user_id: "auth1", analytics_internal: true }]);
    await reportVerifiedPayment(db, payment); expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it("does not infer Waffo payment from subscription activation or a zero amount", async () => {
    enable(); const db = { query: vi.fn() }; vi.stubGlobal("fetch", vi.fn());
    await reportWaffoPayment(db, { id: "delivery", storeId: "store", eventType: "subscription.activated", data: { orderId: "order", amount: "9", currency: "USD" } });
    await reportWaffoPayment(db, { id: "delivery", storeId: "store", eventType: "order.completed", data: { orderId: "order", amount: "0", currency: "USD", merchantProvidedBuyerIdentity: "account", orderMetadata: { sku: "credits_1000" } } });
    expect(db.query).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });
});
