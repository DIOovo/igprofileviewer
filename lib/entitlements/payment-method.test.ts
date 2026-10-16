import { describe, expect, it, vi } from "vitest";
import {
  normalizePassOperationId,
  normalizePaymentMethod,
  reservePayment,
} from "./payment-method";
import type { EntitlementStore } from "./types";

const operationId = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";

function store() {
  return {
    reserve: vi.fn().mockResolvedValue({ ok: true, reservation: { id: "credit", credits: 1, allocations: [] } }),
    reserveStory: vi.fn(),
    reservePass: vi.fn().mockResolvedValue({ ok: true, reservation: { id: "pass", credits: 0, allocations: [], paymentMethod: "pass" } }),
  } as unknown as EntitlementStore;
}

describe("One-Time Pass payment selection", () => {
  it("keeps omitted payment method backward-compatible with credits", () => {
    expect(normalizePaymentMethod(undefined)).toBe("credits");
    expect(normalizePaymentMethod("credits")).toBe("credits");
    expect(normalizePaymentMethod("pass")).toBe("pass");
    expect(normalizePaymentMethod("auto")).toBeNull();
  });

  it("requires a UUID v4 task operation ID for Pass idempotency", () => {
    expect(normalizePassOperationId(operationId)).toBe(operationId);
    expect(normalizePassOperationId("not-a-uuid")).toBeNull();
    expect(normalizePassOperationId(null)).toBeNull();
  });

  it("reserves a Pass only after explicit selection", async () => {
    const entitlements = store();
    await reservePayment({
      store: entitlements,
      identity: { kind: "account", accountId: "account", plan: "free" },
      paymentMethod: "pass",
      requestId: "request",
      operationId,
      operation: "post_lookup",
      requestFingerprint: "post:abc",
      credits: 1,
    });
    expect(entitlements.reservePass).toHaveBeenCalledWith(
      "account", operationId, "post_lookup", "post:abc",
    );
    expect(entitlements.reserve).not.toHaveBeenCalled();
  });

  it("does not silently use a Pass on the legacy credits path", async () => {
    const entitlements = store();
    await reservePayment({
      store: entitlements,
      identity: { kind: "account", accountId: "account", plan: "plus" },
      paymentMethod: "credits",
      requestId: "request",
      operationId: null,
      operation: "profile_lookup",
      requestFingerprint: "profile:nasa",
      credits: 1,
    });
    expect(entitlements.reserve).toHaveBeenCalled();
    expect(entitlements.reservePass).not.toHaveBeenCalled();
  });
});
