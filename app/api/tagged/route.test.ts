import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  identity: vi.fn(),
  verify: vi.fn(),
  upstream: vi.fn(),
  store: {
    claimTurnstileToken: vi.fn(),
    claimViewerFreeAttempt: vi.fn(),
    releaseViewerFreeAttempt: vi.fn(),
    claimSandbaseTaggedCall: vi.fn(),
  },
  cache: { get: vi.fn(), set: vi.fn(), acquireLock: vi.fn(), releaseLock: vi.fn() },
}));

vi.mock("@/lib/entitlements/identity", () => ({ resolveAuthenticatedBillingIdentity: mocks.identity }));
vi.mock("@/lib/entitlements/store", () => ({ createEntitlementStoreFromEnv: () => mocks.store }));
vi.mock("@/lib/security/turnstile", () => ({ verifyTurnstileToken: mocks.verify }));
vi.mock("@/lib/instagram/lookup-cache", () => ({ createInstagramLookupCacheFromEnv: () => mocks.cache }));
vi.mock("@/lib/instagram/sandbase", () => ({ fetchSandbaseTaggedPosts: mocks.upstream }));

import { POST } from "./route";

const reservation = { accountKey: "account", ipKey: "network", requestId: "request", tool: "tagged" };
const result = { ok: true, username: "nasa", posts: [] };

function request() {
  return new Request("https://scaninsta.com/api/tagged", {
    method: "POST",
    headers: { "content-type": "application/json", "x-vercel-forwarded-for": "203.0.113.5" },
    body: JSON.stringify({ username: "@NASA", turnstileToken: "proof" }),
  });
}

describe("Tagged Viewer route", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("SANDBASE_TAGGED_DAILY_LIMIT", "20");
    vi.stubEnv("SANDBASE_API_KEY", "key");
    vi.stubEnv("TURNSTILE_SECRET_KEY", "secret");
    mocks.identity.mockResolvedValue({ accountId: "account" });
    mocks.verify.mockResolvedValue({ ok: true });
    mocks.store.claimTurnstileToken.mockResolvedValue(true);
    mocks.store.claimViewerFreeAttempt.mockResolvedValue({ ok: true, reservation });
    mocks.store.releaseViewerFreeAttempt.mockResolvedValue(undefined);
    mocks.store.claimSandbaseTaggedCall.mockResolvedValue(true);
    mocks.cache.get.mockResolvedValue(null);
    mocks.cache.set.mockResolvedValue(undefined);
    mocks.cache.acquireLock.mockResolvedValue(true);
    mocks.cache.releaseLock.mockResolvedValue(undefined);
  });

  afterEach(() => vi.unstubAllEnvs());

  it("requires sign-in and fresh verification before allowing an upstream lookup", async () => {
    mocks.identity.mockResolvedValueOnce(null);
    expect((await POST(request())).status).toBe(401);

    mocks.store.claimTurnstileToken.mockResolvedValueOnce(false);
    expect((await POST(request())).status).toBe(403);
    expect(mocks.verify).toHaveBeenCalledWith("proof", "secret", {
      expectedAction: "tagged_viewer", remoteIp: "203.0.113.5",
    });
    expect(mocks.store.claimViewerFreeAttempt).not.toHaveBeenCalled();
    expect(mocks.upstream).not.toHaveBeenCalled();
  });

  it("checks the daily account and network allowance, then serves cache without any upstream budget", async () => {
    mocks.store.claimViewerFreeAttempt.mockResolvedValueOnce({ ok: false });
    expect((await POST(request())).status).toBe(429);
    expect(mocks.cache.get).not.toHaveBeenCalled();

    mocks.cache.get.mockResolvedValueOnce(result);
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(result);
    expect(mocks.store.claimViewerFreeAttempt).toHaveBeenCalledWith("account", expect.any(String), "tagged", expect.any(String));
    expect(mocks.upstream).not.toHaveBeenCalled();
    expect(mocks.store.claimSandbaseTaggedCall).not.toHaveBeenCalled();
    expect(mocks.store.releaseViewerFreeAttempt).not.toHaveBeenCalled();
  });

  it("binds upstream calls to the caps and releases the attempt on a failed lookup", async () => {
    mocks.upstream.mockImplementation(async (_username, _id, claim) => {
      await claim();
      return { ok: false, error: { code: "UNAVAILABLE", message: "Unavailable" } };
    });

    expect((await POST(request())).status).toBe(503);
    expect(mocks.store.claimSandbaseTaggedCall).toHaveBeenCalledWith(20, 100);
    expect(mocks.store.releaseViewerFreeAttempt).toHaveBeenCalledWith(reservation);
    expect(mocks.cache.releaseLock).toHaveBeenCalledOnce();
    expect(mocks.cache.set).not.toHaveBeenCalled();
  });
});
