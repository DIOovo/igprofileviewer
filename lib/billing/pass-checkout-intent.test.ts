import { afterEach, describe, expect, it, vi } from "vitest";
import {
  parsePassCheckoutConfirmation,
  parsePassCheckoutIntent,
} from "./pass-checkout-intent";

const INTENT_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";

afterEach(() => vi.useRealTimers());

describe("Pass checkout browser state", () => {
  it("accepts a current fixed-SKU purchase intent", () => {
    vi.setSystemTime(new Date("2026-10-18T10:00:00Z"));
    expect(parsePassCheckoutIntent(JSON.stringify({
      version: 1,
      sku: "pass_1",
      currency: "EUR",
      intentId: INTENT_ID,
      returnTo: "/de/post-viewer",
      createdAt: Date.now(),
    }))).toMatchObject({ sku: "pass_1", currency: "EUR", returnTo: "/de/post-viewer" });
  });

  it("rejects stale, malformed, or unknown-SKU state", () => {
    vi.setSystemTime(new Date("2026-10-18T10:00:00Z"));
    expect(parsePassCheckoutIntent("not-json")).toBeNull();
    expect(parsePassCheckoutIntent(JSON.stringify({
      version: 1,
      sku: "unknown_sku",
      currency: "USD",
      intentId: INTENT_ID,
      returnTo: "/",
      createdAt: Date.now(),
    }))).toBeNull();
    expect(parsePassCheckoutConfirmation(JSON.stringify({
      version: 1,
      intentId: INTENT_ID,
      passesBefore: 0,
      returnTo: "/",
      createdAt: Date.now() - 31 * 60 * 1000,
    }))).toBeNull();
  });
});
