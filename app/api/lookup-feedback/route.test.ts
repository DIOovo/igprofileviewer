import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";
import { feedbackActor } from "@/lib/feedback/config";

const mocks = vi.hoisted(() => ({
  query: vi.fn(), grant: vi.fn(), identity: vi.fn(), guest: vi.fn(),
}));
vi.mock("@/lib/db", () => ({ createDatabaseFromEnv: () => ({ query: mocks.query }) }));
vi.mock("@/lib/entitlements/store", () => ({
  createEntitlementStoreFromEnv: () => ({ grantLookupFeedback: mocks.grant }),
}));
vi.mock("@/lib/entitlements/identity", () => ({ resolveAuthenticatedBillingIdentity: mocks.identity }));
vi.mock("@/lib/experiments/chatgpt", () => ({ requestChatgptGrant: mocks.guest }));

const lookupId = "12345678-1234-4234-8234-123456789abc";
const secret = "local-tests-only";
const origin = "https://scaninsta.test";
const networkHash = createHmac("sha256", secret).update("192.0.2.1").digest("hex");
const lookup = { account_id: "account-a", anonymous_identity_hash: null, operation: "profile_lookup", outcome: "business_error" };

function submit(rating = 1, from = origin, comment = "I would like to save several clips together.") {
  return POST(new Request(`${origin}/api/lookup-feedback`, {
    method: "POST",
    headers: { origin: from, "content-type": "application/json", "x-real-ip": "192.0.2.1" },
    body: JSON.stringify({ lookupId, rating, comment }),
  }));
}

describe("private lookup feedback", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("LOOKUP_FEEDBACK_ENABLED", "true");
    vi.stubEnv("NEXT_PUBLIC_LOOKUP_FEATURE_PROPOSALS_ENABLED", "false");
    vi.stubEnv("ENTITLEMENT_HASH_SECRET", secret);
    mocks.query.mockResolvedValue([lookup]);
    mocks.identity.mockResolvedValue({ accountId: "account-a" });
    mocks.guest.mockResolvedValue("guest-a");
    mocks.grant.mockResolvedValue("granted");
  });
  afterEach(() => vi.unstubAllEnvs());

  it.each([1, 5])("grants the same reward for a rating of %s after an eligible lookup", async (rating) => {
    const response = await submit(rating);
    expect(await response.json()).toEqual({ status: "granted" });
    expect(mocks.grant).toHaveBeenCalledWith(
      feedbackActor("account", "account-a", secret), lookupId,
      expect.objectContaining({ rating, comment: "I would like to save several clips together.", operation: "profile_lookup", outcome: "business_error" }), undefined,
    );
  });

  it("does not accept a cross-site submission or another account's lookup", async () => {
    expect((await submit(5, "https://other.test")).status).toBe(403);
    expect(mocks.query).not.toHaveBeenCalled();
    mocks.identity.mockResolvedValue({ accountId: "account-b" });
    expect((await submit()).status).toBe(403);
    expect(mocks.grant).not.toHaveBeenCalled();
  });

  it("requires a rating and a nonblank feature request before granting a reward", async () => {
    expect((await submit(0)).status).toBe(400);
    expect((await submit(3, origin, "a".repeat(301))).status).toBe(400);
    expect((await submit(3, origin, "")).status).toBe(400);
    expect((await submit(3, origin, " \n ")).status).toBe(400);
    expect(mocks.query).not.toHaveBeenCalled();
    expect(mocks.grant).not.toHaveBeenCalled();
    expect((await submit(3, origin, "  Download multiple Stories  ")).status).toBe(200);
    expect(mocks.grant).toHaveBeenCalledWith(expect.any(String), lookupId, expect.objectContaining({ comment: "Download multiple Stories" }), undefined);
  });

  it("keeps guest rewards bound to the signed offer and lookup network", async () => {
    mocks.query.mockResolvedValue([{ ...lookup, account_id: null, anonymous_identity_hash: networkHash }]);
    const response = await submit();
    expect(response.status).toBe(200);
    expect(mocks.grant).toHaveBeenCalledWith(
      feedbackActor("guest", "guest-a", secret), lookupId, expect.any(Object), networkHash,
    );
    mocks.guest.mockResolvedValue(null);
    expect((await submit()).status).toBe(403);
    expect(mocks.grant).toHaveBeenCalledTimes(1);
  });

  it.each([1, 5])("still awards the guest bonus for a rating of %s without a proposal", async (rating) => {
    vi.stubEnv("NEXT_PUBLIC_LOOKUP_FEATURE_PROPOSALS_ENABLED", "true");
    mocks.query.mockResolvedValue([{ ...lookup, account_id: null, anonymous_identity_hash: networkHash }]);
    const response = await POST(new Request(`${origin}/api/lookup-feedback`, {
      method: "POST",
      headers: { origin, "content-type": "application/json", "x-real-ip": "192.0.2.1" },
      body: JSON.stringify({ lookupId, rating }),
    }));
    expect(await response.json()).toEqual({ status: "granted" });
    expect(mocks.grant).toHaveBeenCalledWith(
      feedbackActor("guest", "guest-a", secret), lookupId, expect.objectContaining({ rating, comment: "" }), networkHash,
    );
  });

  it("rejects ineligible lookups and preserves the duplicate and network limit decisions", async () => {
    mocks.query.mockResolvedValueOnce([]);
    expect((await submit()).status).toBe(403);
    expect(mocks.grant).not.toHaveBeenCalled();
    mocks.grant.mockResolvedValueOnce("already_claimed").mockResolvedValueOnce("network_limit");
    expect(await (await submit()).json()).toEqual({ status: "already_claimed" });
    expect((await submit()).status).toBe(429);
  });
});
