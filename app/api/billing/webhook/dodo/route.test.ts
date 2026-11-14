import { createHmac } from "node:crypto";
import DodoPayments from "dodopayments";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ createClient: vi.fn(), database: vi.fn(), process: vi.fn() }));
vi.mock("@/lib/billing/dodo", () => ({ createDodoClient: mocks.createClient }));
vi.mock("@/lib/db", () => ({ createDatabaseFromEnv: mocks.database }));
vi.mock("@/lib/billing/dodo-webhook", () => ({ processDodoWebhook: mocks.process }));
import { POST } from "./route";
const secret = Buffer.from("a-test-signing-key-not-a-real-secret").toString("base64");
const key = `whsec_${secret}`;
function request(business = "bus_test", signatureValid = true, timestamp = Math.floor(Date.now()/1000)) {
  const body = JSON.stringify({ business_id: business, type: "payment.succeeded", timestamp: new Date().toISOString(), data: { payment_id: "pay_test" } });
  const id = "evt_test";
  const signature = createHmac("sha256", Buffer.from(secret, "base64")).update(`${id}.${timestamp}.${body}`).digest("base64");
  return new Request("https://example.test/api/billing/webhook/dodo", { method: "POST", body, headers: {
    "webhook-id": id, "webhook-timestamp": String(timestamp), "webhook-signature": `v1,${signatureValid ? signature : "invalid"}`,
  } });
}
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("DODO_PAYMENTS_BUSINESS_ID", "bus_test");
  vi.stubEnv("DODO_PAYMENTS_WEBHOOK_KEY", key);
  mocks.createClient.mockReturnValue(new DodoPayments({ bearerToken: "test", webhookKey: key, environment: "test_mode", maxRetries: 0 }));
  mocks.database.mockReturnValue({ query: vi.fn() });
  mocks.process.mockResolvedValue("fulfilled");
});
afterEach(() => vi.unstubAllEnvs());
describe("Dodo webhook boundary", () => {
  it("verifies a real SDK signature before fulfillment", async () => {
    expect((await POST(request())).status).toBe(200);
    expect(mocks.process).toHaveBeenCalledTimes(1);
  });
  it("rejects wrong signatures and old timestamps without database access", async () => {
    expect((await POST(request("bus_test", false))).status).toBe(401);
    expect((await POST(request("bus_test", true, 1))).status).toBe(401);
    expect(mocks.database).not.toHaveBeenCalled();
  });
  it("rejects a correctly signed event from the wrong business", async () => {
    expect((await POST(request("bus_other"))).status).toBe(401);
    expect(mocks.process).not.toHaveBeenCalled();
  });
  it("returns 500 after transactional failure rather than acknowledging success", async () => {
    mocks.process.mockRejectedValueOnce(new Error("rollback"));
    expect((await POST(request())).status).toBe(500);
    expect((await POST(request())).status).toBe(200);
  });
  it("acknowledges verified foreign events without treating them as a purchase", async () => {
    mocks.process.mockResolvedValueOnce("ignored");
    expect((await POST(request())).status).toBe(200);
  });
  it("logs a safe error code without leaking payment or database details", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      mocks.process.mockRejectedValueOnce(new Error("DODO_UNTRUSTED_CHECKOUT_SESSION"));
      expect((await POST(request())).status).toBe(500);
      expect(log).toHaveBeenLastCalledWith("[billing:dodo] webhook processing failed", {
        eventType: "payment.succeeded", errorCode: "DODO_UNTRUSTED_CHECKOUT_SESSION",
      });
      mocks.process.mockRejectedValueOnce(new Error("sensitive upstream response"));
      expect((await POST(request())).status).toBe(500);
      expect(JSON.stringify(log.mock.calls)).not.toContain("sensitive upstream response");
    } finally { log.mockRestore(); }
  });
  it("fails closed when secrets are absent", async () => {
    vi.stubEnv("DODO_PAYMENTS_WEBHOOK_KEY", "");
    expect((await POST(request())).status).toBe(503);
    expect(mocks.process).not.toHaveBeenCalled();
  });
});
