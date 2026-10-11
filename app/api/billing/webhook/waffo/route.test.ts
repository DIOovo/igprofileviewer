import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  verifyWebhook: vi.fn(),
  createDatabaseFromEnv: vi.fn(),
  processWaffoWebhookEvent: vi.fn(),
}));

vi.mock("@waffo/pancake-ts", () => ({ verifyWebhook: mocks.verifyWebhook }));
vi.mock("@/lib/db", () => ({ createDatabaseFromEnv: mocks.createDatabaseFromEnv }));
vi.mock("@/lib/billing/webhook", () => ({
  processWaffoWebhookEvent: mocks.processWaffoWebhookEvent,
}));

import { POST } from "./route";

const db = { query: vi.fn() };

function request(signature?: string, body = '{"eventType":"subscription.activated"}') {
  const headers = new Headers();
  if (signature) headers.set("x-waffo-signature", signature);
  return new Request("https://scaninsta.com/api/billing/webhook/waffo", {
    method: "POST",
    headers,
    body,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("WAFFO_STORE_ID", "STO_1VAinMVJBFguL9QFnuxfBL");
  mocks.createDatabaseFromEnv.mockReturnValue(db);
  mocks.verifyWebhook.mockReturnValue({
    id: "delivery-uuid",
    eventType: "subscription.activated",
    storeId: "STO_1VAinMVJBFguL9QFnuxfBL",
    data: { orderId: "order-id", orderMetadata: { sku: "plus_monthly" } },
  });
  mocks.processWaffoWebhookEvent.mockResolvedValue({ outcome: "fulfilled" });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("POST /api/billing/webhook/waffo", () => {
  it("rejects a request missing the signature header", async () => {
    const response = await POST(request(undefined));
    expect(response.status).toBe(401);
    expect(mocks.verifyWebhook).not.toHaveBeenCalled();
    expect(mocks.processWaffoWebhookEvent).not.toHaveBeenCalled();
  });

  it("rejects an invalid signature without touching the database", async () => {
    mocks.verifyWebhook.mockImplementation(() => {
      throw new Error("bad signature");
    });
    const response = await POST(request("t=1,v1=bad"));
    expect(response.status).toBe(401);
    expect(mocks.createDatabaseFromEnv).not.toHaveBeenCalled();
    expect(mocks.processWaffoWebhookEvent).not.toHaveBeenCalled();
  });

  it("verifies before parsing JSON and processes a valid event", async () => {
    const response = await POST(request("t=1,v1=ok", '{"eventType":"subscription.activated"}'));
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("OK");
    expect(mocks.verifyWebhook).toHaveBeenCalledWith(
      '{"eventType":"subscription.activated"}',
      "t=1,v1=ok",
    );
    expect(mocks.processWaffoWebhookEvent).toHaveBeenCalledWith(db, {
      id: "delivery-uuid",
      eventType: "subscription.activated",
      storeId: "STO_1VAinMVJBFguL9QFnuxfBL",
      data: { orderId: "order-id", orderMetadata: { sku: "plus_monthly" } },
    });
  });

  it("fails closed when the expected store is not configured", async () => {
    vi.stubEnv("WAFFO_STORE_ID", "");
    const response = await POST(request("t=1,v1=ok"));
    expect(response.status).toBe(500);
    expect(mocks.createDatabaseFromEnv).not.toHaveBeenCalled();
    expect(mocks.processWaffoWebhookEvent).not.toHaveBeenCalled();
  });

  it("rejects a signed event from another store before touching the database", async () => {
    mocks.verifyWebhook.mockReturnValue({
      id: "delivery-uuid",
      eventType: "subscription.activated",
      storeId: "STO_old_shared_store",
      data: { orderId: "order-id", orderMetadata: { sku: "plus_monthly" } },
    });
    const response = await POST(request("t=1,v1=ok"));
    expect(response.status).toBe(401);
    expect(mocks.createDatabaseFromEnv).not.toHaveBeenCalled();
    expect(mocks.processWaffoWebhookEvent).not.toHaveBeenCalled();
  });

  it("returns 500 when the database is not configured", async () => {
    mocks.createDatabaseFromEnv.mockReturnValue(null);
    const response = await POST(request("t=1,v1=ok"));
    expect(response.status).toBe(500);
    expect(mocks.processWaffoWebhookEvent).not.toHaveBeenCalled();
  });

  it("returns 500 without leaking payload when processing fails", async () => {
    mocks.processWaffoWebhookEvent.mockRejectedValue(new Error("db down"));
    const response = await POST(request("t=1,v1=ok"));
    expect(response.status).toBe(500);
    expect(await response.text()).toBe("Processing failed");
  });

  it.each(["missing_identity", "unknown_sku"])(
    "returns 500 for retryable %s outcomes",
    async (outcome) => {
      mocks.processWaffoWebhookEvent.mockResolvedValue({ outcome });
      const response = await POST(request("t=1,v1=ok"));
      expect(response.status).toBe(500);
      expect(await response.text()).toBe("Processing failed");
    },
  );
});
