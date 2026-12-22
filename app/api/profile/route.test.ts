import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ProfileResponse } from "@/lib/types";

const mocks = vi.hoisted(() => ({
  createCache: vi.fn(),
  createEntitlements: vi.fn(),
  resolveIdentity: vi.fn(),
  resolveAuthenticatedIdentity: vi.fn(),
  lookup: vi.fn(),
  verify: vi.fn(),
  socialCrawl: vi.fn(),
}));

vi.mock("@/lib/profile/cache", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/profile/cache")>(),
  createProfileCacheFromEnv: mocks.createCache,
}));
vi.mock("@/lib/entitlements/store", () => ({ createEntitlementStoreFromEnv: mocks.createEntitlements }));
vi.mock("@/lib/entitlements/identity", () => ({
  resolveBillingIdentity: mocks.resolveIdentity,
  resolveAuthenticatedBillingIdentity: mocks.resolveAuthenticatedIdentity,
}));
vi.mock("@/lib/feature-flags", () => ({ isFreeTierEnabled: () => Promise.resolve(true) }));
vi.mock("@/lib/profile/service", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/profile/service")>(),
  getProfileWithCache: mocks.lookup,
}));
vi.mock("@/lib/security/turnstile", () => ({ verifyTurnstileToken: mocks.verify }));
vi.mock("@/lib/profile/socialcrawl", () => ({ fetchSocialCrawlProfile: mocks.socialCrawl }));

import { POST } from "./route";

const profile: ProfileResponse = {
  ok: true,
  profile: {
    username: "nasa", fullName: null, bio: null, avatarUrl: null,
    followers: null, following: null, posts: null, isVerified: null,
    recentPosts: [], recentPostsStatus: "empty", fetchedAt: "2026-09-21T00:00:00.000Z",
  },
};
const cache = { get: vi.fn() };
const reservation = { id: "free:reservation", credits: 1, allocations: [] };
const passReservation = {
  id: "pass-reservation",
  credits: 0,
  allocations: [],
  paymentMethod: "pass" as const,
  leaseToken: "pass-lease",
};
const PASS_OPERATION_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const entitlements = {
  claimTurnstileToken: vi.fn().mockResolvedValue(true),
  incrementBaseRate: vi.fn().mockResolvedValue(1),
  reserve: vi.fn().mockResolvedValue({ ok: true, reservation }),
  reservePass: vi.fn().mockResolvedValue({ ok: true, reservation: passReservation }),
  claimViewerFreeAttempt: vi.fn(),
  claimSandbaseProfileCall: vi.fn(),
  finishViewerFreeAttempt: vi.fn().mockResolvedValue(undefined),
  commit: vi.fn().mockResolvedValue(undefined),
  release: vi.fn().mockResolvedValue(undefined),
  recordUsage: vi.fn().mockResolvedValue(undefined),
};

function request(body: unknown, ip = "203.0.113.5") {
  return new Request("https://scaninsta.com/api/profile", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.stubEnv("PROFILE_LOOKUP_ENABLED", "true");
  vi.stubEnv("ENABLE_MOCK", "0");
  vi.stubEnv("SOCIALCRAWL_API_KEY", "provider-key");
  vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "site-key");
  vi.stubEnv("TURNSTILE_SECRET_KEY", "turnstile-secret");
  mocks.createCache.mockReturnValue(cache);
  cache.get.mockReset().mockResolvedValue(null);
  mocks.createEntitlements.mockReturnValue(entitlements);
  mocks.resolveIdentity.mockImplementation(async (identityHash: string) => ({ kind: "anonymous", identityHash, plan: "free" }));
  mocks.verify.mockResolvedValue({ ok: true });
  mocks.lookup.mockResolvedValue({ response: profile, providerCreditsUsed: null, cacheHit: false });
  entitlements.claimTurnstileToken.mockResolvedValue(true);
  entitlements.incrementBaseRate.mockResolvedValue(1);
  entitlements.reserve.mockResolvedValue({ ok: true, reservation });
  entitlements.reservePass.mockResolvedValue({ ok: true, reservation: passReservation });
});

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("POST /api/profile", () => {
  it.each([["instagram-profile:nasa", "insufficient"], ["instagram-profile-about:nasa", "unavailable"]] as const)(
    "returns the public preview from %s with zero usage charges",
    async (cacheKey, recentPostsStatus) => {
      if (!profile.ok) throw new Error("Expected a profile fixture");
      vi.stubEnv("SOCIALCRAWL_API_KEY", "");
      const recentPosts = recentPostsStatus === "unavailable" ? [] : [{
        id: "example", thumbnailUrl: "https://example.com/post.jpg", isVideo: false,
        url: "https://www.instagram.com/p/example/", authorUsername: "nasa",
      }];
      const cached = { ok: true, profile: { ...profile.profile, recentPosts, recentPostsStatus } };
      cache.get.mockImplementation(async (key: string) => key === cacheKey ? cached : null);

      const response = await POST(request({
        input: "@NASA", billingMode: "free", cacheOnly: true, turnstileToken: "verified-token",
      }));

      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject(cached);
      expect(cache.get.mock.calls.flat()).toEqual(cacheKey.startsWith("instagram-profile-about")
        ? ["instagram-profile:nasa", cacheKey] : [cacheKey]);
      expect(mocks.lookup).not.toHaveBeenCalled();
      expect(mocks.socialCrawl).not.toHaveBeenCalled();
      expect(entitlements.reserve).not.toHaveBeenCalled();
      expect(entitlements.claimViewerFreeAttempt).not.toHaveBeenCalled();
      expect(entitlements.recordUsage).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
        accountId: null, credits: 0, cacheHit: true,
        providerCallPerformed: false, providerCreditsUsed: 0, outcome: "success",
      }));
    },
  );

  it.each([null, { ok: false, error: { code: "PRIVATE" } }])(
    "offers sign-in on a missing or unusable preview without calling the provider",
    async (cached) => {
      cache.get.mockResolvedValueOnce(cached).mockResolvedValue(cached ? profile : null);
      const response = await POST(request({ input: "nasa", billingMode: "free", cacheOnly: true, turnstileToken: "token" }));
      expect(response.status).toBe(401);
      expect(await response.json()).toMatchObject({ ok: false, error: { code: "AUTH_REQUIRED" } });
      expect(mocks.lookup).not.toHaveBeenCalled();
      expect(mocks.socialCrawl).not.toHaveBeenCalled();
      expect(entitlements.reserve).not.toHaveBeenCalled();
    },
  );

  it("keeps verification and IP limits in front of the preview cache", async () => {
    const body = { input: "nasa", billingMode: "free", cacheOnly: true, turnstileToken: "token" };
    entitlements.claimTurnstileToken.mockResolvedValueOnce(false);
    entitlements.incrementBaseRate.mockResolvedValueOnce(61);
    expect((await POST(request(body))).status).toBe(403);
    expect((await POST(request(body))).status).toBe(429);
    expect(cache.get).not.toHaveBeenCalled();
    expect(mocks.lookup).not.toHaveBeenCalled();
    expect(mocks.socialCrawl).not.toHaveBeenCalled();
  });

  it("does not turn a failed cache read into an upstream request", async () => {
    cache.get.mockRejectedValueOnce(new Error("Redis unavailable"));
    const response = await POST(request({ input: "nasa", billingMode: "free", cacheOnly: true, turnstileToken: "token" }));
    expect(response.status).toBe(500);
    expect(mocks.lookup).not.toHaveBeenCalled();
    expect(mocks.socialCrawl).not.toHaveBeenCalled();
  });

  it.each([undefined, "false", "0", "TRUE", ""])(
    "keeps PROFILE_LOOKUP_ENABLED first when set to %s",
    async (value) => {
      vi.stubEnv("PROFILE_LOOKUP_ENABLED", value);
      const response = await POST(new Request("https://scaninsta.com/api/profile", { method: "POST", body: "{" }));
      expect(response.status).toBe(503);
      expect(mocks.createCache).not.toHaveBeenCalled();
      expect(mocks.verify).not.toHaveBeenCalled();
      expect(entitlements.reserve).not.toHaveBeenCalled();
      expect(mocks.lookup).not.toHaveBeenCalled();
    },
  );

  it("validates the request before Turnstile", async () => {
    expect((await POST(request({ input: "not valid!", turnstileToken: "token" }))).status).toBe(400);
    expect(mocks.verify).not.toHaveBeenCalled();
    expect(entitlements.reserve).not.toHaveBeenCalled();
  });

  it.each(["free", "plus", "pro", "team"])("requires Turnstile for every %s web lookup", async () => {
    mocks.resolveIdentity.mockResolvedValue({ kind: "account", accountId: "account", plan: "plus" });
    mocks.verify.mockResolvedValue({
      ok: false, status: 403,
      error: { code: "BOT_VERIFICATION_REQUIRED", message: "Please complete the verification and try again." },
    });
    const response = await POST(request({ input: "nasa" }));
    expect(response.status).toBe(403);
    expect(mocks.resolveIdentity).not.toHaveBeenCalled();
    expect(entitlements.reserve).not.toHaveBeenCalled();
    expect(mocks.lookup).not.toHaveBeenCalled();
  });

  it("fails closed on Siteverify outage without quota, credits, or provider work", async () => {
    mocks.verify.mockResolvedValue({
      ok: false, status: 503,
      error: { code: "BOT_VERIFICATION_UNAVAILABLE", message: "Verification is temporarily unavailable. Please try again shortly." },
    });
    const response = await POST(request({ input: "nasa", turnstileToken: "token" }));
    expect(response.status).toBe(503);
    expect(entitlements.reserve).not.toHaveBeenCalled();
    expect(mocks.lookup).not.toHaveBeenCalled();
  });

  it.each(["invalid", "expired", "wrong-action"])(
    "rejects a %s token without consuming quota or calling the provider",
    async () => {
      mocks.verify.mockResolvedValue({
        ok: false, status: 403,
        error: { code: "BOT_VERIFICATION_REQUIRED", message: "Please complete the verification and try again." },
      });
      const response = await POST(request({ input: "nasa", turnstileToken: "bad-token" }));
      expect(response.status).toBe(403);
      expect(entitlements.reserve).not.toHaveBeenCalled();
      expect(entitlements.commit).not.toHaveBeenCalled();
      expect(mocks.lookup).not.toHaveBeenCalled();
    },
  );

  it("rejects replay of an otherwise verified token", async () => {
    entitlements.claimTurnstileToken.mockResolvedValue(false);
    const response = await POST(request({ input: "nasa", turnstileToken: "reused" }));
    expect(response.status).toBe(403);
    expect(entitlements.reserve).not.toHaveBeenCalled();
    expect(mocks.lookup).not.toHaveBeenCalled();
  });

  it("allows the first three free requests with new tokens and rejects the fourth", async () => {
    let count = 0;
    entitlements.reserve.mockImplementation(async () =>
      ++count <= 3 ? { ok: true, reservation: { ...reservation, id: `free:${count}` } } : { ok: false, reason: "limit_reached" },
    );
    const responses = [];
    for (let index = 1; index <= 4; index += 1) {
      responses.push(await POST(request({ input: "nasa", turnstileToken: `token-${index}` })));
    }
    expect(responses.map(({ status }) => status)).toEqual([200, 200, 200, 429]);
    await expect(responses[3].json()).resolves.toEqual({
      ok: false,
      error: {
        code: "FREE_DAILY_LIMIT_REACHED",
        message: "Sign in for the daily free Profile Viewer lookup or use Credits for additional lookups.",
        pricingUrl: "/pricing",
        freeResetsAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T00:00:00\.000Z$/),
      },
    });
    expect(mocks.lookup).toHaveBeenCalledTimes(3);
  });

  it.each([
    ["in_progress", 409, "FREE_VIEWER_LOOKUP_IN_PROGRESS", undefined],
    ["account_limit", 429, "FREE_VIEWER_DAILY_LIMIT_REACHED", "2026-12-04T00:00:00.000Z"],
  ])("distinguishes a free Profile request blocked by %s", async (reason, status, code, freeResetsAt) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-03T23:55:00.000Z"));
    mocks.resolveAuthenticatedIdentity.mockResolvedValue({ accountId: "account", plan: "free" });
    entitlements.claimViewerFreeAttempt.mockResolvedValue({ ok: false, reason });
    const response = await POST(request({ input: "nasa", turnstileToken: "fresh", billingMode: "free" }));
    const result = await response.json();
    expect(response.status).toBe(status);
    expect(result.error.code).toBe(code);
    expect(result.error.freeResetsAt).toBe(freeResetsAt);
    expect(mocks.lookup).not.toHaveBeenCalled();
  });

  it("clears the free lookup's pending marker after the lookup finishes", async () => {
    mocks.resolveAuthenticatedIdentity.mockResolvedValue({ accountId: "account", plan: "free" });
    const freeAttempt = { tool: "profile", requestId: "r1", pendingKeys: ["account-pending", "ip-pending"] };
    entitlements.claimViewerFreeAttempt.mockResolvedValue({ ok: true, reservation: freeAttempt });
    const response = await POST(request({ input: "nasa", turnstileToken: "fresh", billingMode: "free" }));
    expect(response.status).toBe(200);
    expect(entitlements.finishViewerFreeAttempt).toHaveBeenCalledWith(freeAttempt);
  });

  it("derives anonymous identity from IP without any cookie quota", async () => {
    await POST(request({ input: "nasa", turnstileToken: "a" }, "203.0.113.5"));
    await POST(request({ input: "nasa", turnstileToken: "b" }, "203.0.113.6"));
    const identities = mocks.resolveIdentity.mock.calls.map(([hash]) => hash);
    expect(identities[0]).not.toBe(identities[1]);
    expect(entitlements.reserve.mock.calls[0][0]).toMatchObject({ kind: "anonymous", plan: "free" });
  });

  it("keeps the three-query Free allowance independent for different IP identities", async () => {
    const counts = new Map<string, number>();
    entitlements.reserve.mockImplementation(async (identity) => {
      const count = (counts.get(identity.identityHash) ?? 0) + 1;
      counts.set(identity.identityHash, count);
      return count <= 3
        ? { ok: true, reservation: { ...reservation, id: `free:${identity.identityHash}:${count}` } }
        : { ok: false, reason: "limit_reached" };
    });
    const statuses: number[] = [];
    for (const ip of ["203.0.113.5", "203.0.113.6"]) {
      for (let index = 1; index <= 4; index += 1) {
        statuses.push((await POST(request({ input: "nasa", turnstileToken: `${ip}-${index}` }, ip))).status);
      }
    }
    expect(statuses).toEqual([200, 200, 200, 429, 200, 200, 200, 429]);
  });

  it.each([
    ["plus", 1000, "pro"],
    ["pro", 3000, "team"],
    ["team", 8000, null],
  ] as const)("returns the configured %s monthly limit response", async (plan, limit, upgradePlan) => {
    mocks.resolveIdentity.mockResolvedValue({ kind: "account", accountId: "account", plan });
    entitlements.reserve.mockResolvedValue({ ok: false, reason: "limit_reached" });
    const response = await POST(request({ input: "nasa", turnstileToken: "token" }));
    expect(response.status).toBe(402);
    await expect(response.json()).resolves.toMatchObject({
      error: {
        code: "MONTHLY_CREDIT_LIMIT_REACHED",
        message: `You've used ${limit.toLocaleString("en-US")} lookups this month.`,
        upgradeUrl: "/pricing", upgradePlan, extraCreditsAvailable: true,
      },
    });
  });

  it("uses the shared cache service, commits success, and writes a minimized usage ledger", async () => {
    mocks.lookup.mockImplementation(async (_username, dependencies) => {
      dependencies.onCacheEvent("hit");
      return { response: profile, providerCreditsUsed: null, cacheHit: true };
    });
    const response = await POST(request({ input: "https://instagram.com/nasa/", turnstileToken: "fresh" }));
    expect(response.status).toBe(200);
    expect(mocks.verify).toHaveBeenCalledWith("fresh", "turnstile-secret", expect.objectContaining({ expectedAction: "profile_viewer" }));
    expect(mocks.lookup).toHaveBeenCalledWith("nasa", expect.objectContaining({ cache }));
    expect(entitlements.commit).toHaveBeenCalledWith(reservation);
    expect(entitlements.recordUsage).toHaveBeenCalledWith(expect.objectContaining({
      credits: 1, cacheHit: true, providerCallPerformed: false, providerCreditsUsed: 0,
      usernameHash: expect.stringMatching(/^[a-f0-9]{64}$/),
    }));
    expect(entitlements.recordUsage.mock.calls[0][0]).not.toHaveProperty("username");
  });

  it.each([200, 402])("uses SandBase first and preserves the existing route after response %s", async (status) => {
    vi.stubEnv("SANDBASE_API_KEY", "test-key");
    vi.stubEnv("SANDBASE_PROFILE_DAILY_LIMIT", "10");
    entitlements.claimSandbaseProfileCall.mockResolvedValueOnce(true);
    mocks.resolveIdentity.mockResolvedValueOnce({ kind: "account", accountId: "account-id", plan: "plus" });
    mocks.lookup.mockImplementationOnce(async (username, dependencies) => ({
      ...await dependencies.fetchProfile(username, "lookup"),
      cacheHit: false,
    }));
    if (status === 402) mocks.socialCrawl.mockResolvedValueOnce({ response: profile, providerCreditsUsed: 2 });
    const provider = vi.fn().mockResolvedValueOnce(Response.json({ data: {
      username: "nasa",
      is_private: false,
      edge_followed_by: { count: 100 },
      edge_follow: { count: 2 },
      edge_owner_to_timeline_media: { count: 0, edges: [] },
    } }, { status }));
    vi.stubGlobal("fetch", provider);

    const response = await POST(request({ input: "nasa", turnstileToken: "fresh" }));

    expect(response.status).toBe(200);
    expect(entitlements.claimSandbaseProfileCall).toHaveBeenCalledWith(10);
    expect(provider).toHaveBeenCalledOnce();
    expect(mocks.socialCrawl).toHaveBeenCalledTimes(status === 200 ? 0 : 1);
    expect(entitlements.commit).toHaveBeenCalledOnce();
    expect(entitlements.recordUsage).toHaveBeenCalledWith(expect.objectContaining({
      credits: 1, providerCallPerformed: true, providerCreditsUsed: status === 200 ? 0 : 2,
    }));
  });

  it("uses exactly one Pass for a successful task without reserving credits", async () => {
    mocks.resolveIdentity.mockResolvedValue({ kind: "account", accountId: "account", plan: "free" });
    const response = await POST(request({
      input: "nasa",
      turnstileToken: "fresh",
      paymentMethod: "pass",
      operationId: PASS_OPERATION_ID,
    }));
    expect(response.status).toBe(200);
    expect(entitlements.reservePass).toHaveBeenCalledWith(
      "account", PASS_OPERATION_ID, "profile_lookup", expect.stringMatching(/^[a-f0-9]{64}$/),
    );
    expect(entitlements.reserve).not.toHaveBeenCalled();
    expect(entitlements.commit).toHaveBeenCalledWith(passReservation);
    expect(entitlements.recordUsage).toHaveBeenCalledWith(expect.objectContaining({ credits: 0 }));
  });

  it("releases a Pass when the task fails", async () => {
    mocks.resolveIdentity.mockResolvedValue({ kind: "account", accountId: "account", plan: "free" });
    mocks.lookup.mockResolvedValue({ response: { ok: false, error: { code: "UPSTREAM_TIMEOUT", message: "failed" } }, providerCreditsUsed: null, cacheHit: false });
    const response = await POST(request({
      input: "nasa", turnstileToken: "fresh", paymentMethod: "pass", operationId: PASS_OPERATION_ID,
    }));
    expect(response.status).toBe(504);
    expect(entitlements.release).toHaveBeenCalledWith(passReservation);
    expect(entitlements.commit).not.toHaveBeenCalled();
  });

  it.each([
    ["no_pass", 402, "ONE_TIME_PASS_REQUIRED"],
    ["operation_in_progress", 409, "PASS_OPERATION_CONFLICT"],
    ["already_committed", 409, "PASS_OPERATION_CONFLICT"],
  ] as const)("blocks Pass outcome %s before provider work", async (reason, status, code) => {
    mocks.resolveIdentity.mockResolvedValue({ kind: "account", accountId: "account", plan: "free" });
    entitlements.reservePass.mockResolvedValue({ ok: false, reason });
    const response = await POST(request({
      input: "nasa", turnstileToken: "fresh", paymentMethod: "pass", operationId: PASS_OPERATION_ID,
    }));
    expect(response.status).toBe(status);
    await expect(response.json()).resolves.toMatchObject({ error: { code } });
    expect(mocks.lookup).not.toHaveBeenCalled();
  });

  it("rejects Pass use without a signed-in account", async () => {
    const response = await POST(request({
      input: "nasa", turnstileToken: "fresh", paymentMethod: "pass", operationId: PASS_OPERATION_ID,
    }));
    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({ error: { code: "AUTH_REQUIRED" } });
    expect(entitlements.reservePass).not.toHaveBeenCalled();
    expect(mocks.lookup).not.toHaveBeenCalled();
  });

  it("releases a reservation on provider failure and records zero product credits", async () => {
    mocks.lookup.mockResolvedValue({ response: { ok: false, error: { code: "UPSTREAM_TIMEOUT", message: "failed" } }, providerCreditsUsed: null, cacheHit: false });
    const response = await POST(request({ input: "nasa", turnstileToken: "fresh" }));
    expect(response.status).toBe(504);
    expect(entitlements.release).toHaveBeenCalledWith(reservation);
    expect(entitlements.commit).not.toHaveBeenCalled();
    expect(entitlements.recordUsage).toHaveBeenCalledWith(expect.objectContaining({ credits: 0, outcome: "provider_error" }));
  });

  it("fails closed when entitlement infrastructure is not configured", async () => {
    mocks.createEntitlements.mockReturnValue(null);
    const response = await POST(request({ input: "nasa", turnstileToken: "fresh" }));
    expect(response.status).toBe(503);
    expect(mocks.verify).not.toHaveBeenCalled();
    expect(mocks.lookup).not.toHaveBeenCalled();
  });
});
