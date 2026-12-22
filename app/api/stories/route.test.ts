import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createStore: vi.fn(),
  resolveIdentity: vi.fn(),
  createCache: vi.fn(),
  getStories: vi.fn(),
  fetchStories: vi.fn(),
  verifyTurnstile: vi.fn(),
}));

vi.mock("@/lib/entitlements/store", () => ({ createEntitlementStoreFromEnv: mocks.createStore }));
vi.mock("@/lib/entitlements/identity", () => ({ resolveBillingIdentity: mocks.resolveIdentity }));
vi.mock("@/lib/feature-flags", () => ({ isFreeTierEnabled: () => Promise.resolve(true) }));
vi.mock("@/lib/stories/cache", () => ({ createStoryCacheFromEnv: mocks.createCache }));
vi.mock("@/lib/stories/service", () => ({ getStoriesWithCache: mocks.getStories }));
vi.mock("@/lib/stories/socialcrawl", () => ({ fetchSocialCrawlStories: mocks.fetchStories }));
vi.mock("@/lib/security/turnstile", () => ({ verifyTurnstileToken: mocks.verifyTurnstile }));

import { POST } from "./route";

const active = {
  ok: true as const,
  status: "ACTIVE_STORIES" as const,
  account: { username: "nasa" },
  stories: [
    { id: "1", mediaType: "image" as const, mediaUrl: "https://example.com/1.jpg", thumbnailUrl: null, durationSeconds: null, publishedAt: null, caption: null, author: null },
    { id: "2", mediaType: "video" as const, mediaUrl: "https://example.com/2.mp4", thumbnailUrl: "https://example.com/2.jpg", durationSeconds: 8.5, publishedAt: "2026-10-04T12:20:21.000Z", caption: null, author: null },
  ],
};
const empty = { ok: true as const, status: "NO_ACTIVE_STORIES" as const, account: { username: "nasa" }, stories: [] };
const diagnostics = { dropped: 0, hasMore: false, total: null, pageSize: 2 };

function request(body: object) {
  return new Request("http://localhost/api/stories", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.10" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/stories", () => {
  const store = {
    claimTurnstileToken: vi.fn(),
    incrementBaseRate: vi.fn(),
    reserveStory: vi.fn(),
    claimSandbaseStoriesCall: vi.fn(),
    commit: vi.fn(),
    release: vi.fn(),
    recordUsage: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("STORY_LOOKUP_ENABLED", "true");
    vi.stubEnv("SOCIALCRAWL_API_KEY", "provider-key");
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "site-key");
    vi.stubEnv("TURNSTILE_SECRET_KEY", "secret-key");
    mocks.createStore.mockReturnValue(store);
    mocks.createCache.mockReturnValue({});
    mocks.resolveIdentity.mockResolvedValue({ kind: "anonymous", identityHash: "story-free", plan: "free" });
    mocks.verifyTurnstile.mockResolvedValue({ ok: true });
    store.claimTurnstileToken.mockResolvedValue(true);
    store.incrementBaseRate.mockResolvedValue(1);
    store.reserveStory.mockResolvedValue({ ok: true, reservation: { id: "free-story:req", credits: 1, allocations: [] } });
    store.commit.mockResolvedValue(undefined);
    store.release.mockResolvedValue(undefined);
    store.recordUsage.mockResolvedValue(undefined);
    mocks.fetchStories.mockResolvedValue({ response: active, providerCreditsUsed: 5, diagnostics });
    mocks.getStories.mockImplementation(async (_username, dependencies) => ({
      ...(await dependencies.fetchStories()),
      cacheHit: false,
    }));
  });

  it("fails closed at the kill switch before verification, quota, cache, or provider work", async () => {
    vi.stubEnv("STORY_LOOKUP_ENABLED", "false");
    const response = await POST(request({ username: "nasa", turnstileToken: "token" }));
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ ok: false, error: { code: "STORY_LOOKUP_DISABLED" } });
    expect(mocks.createStore).not.toHaveBeenCalled();
    expect(mocks.createCache).not.toHaveBeenCalled();
    expect(mocks.verifyTurnstile).not.toHaveBeenCalled();
    expect(mocks.fetchStories).not.toHaveBeenCalled();
  });

  it.each([200, 429, 504])("tries SandBase first on a paid cache miss and preserves settlement after %s", async (status) => {
    vi.stubEnv("SANDBASE_API_KEY", "test-key");
    vi.stubEnv("SANDBASE_STORIES_DAILY_LIMIT", "20");
    store.claimSandbaseStoriesCall.mockResolvedValueOnce(true);
    const upstream = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json({ data: {
      items: [{
        id: "1", media_type: 1, expiring_at: Math.floor(Date.now() / 1_000) + 300,
        image_versions: { items: [{ url: "https://cdninstagram.example/story.jpg" }] },
      }],
      additional_data: { user: { username: "nasa", is_private: false } },
    } }, { status }));
    try {
      const response = await POST(request({ username: "nasa", turnstileToken: "token" }));
      expect(response.status).toBe(200);
      expect(store.claimSandbaseStoriesCall).toHaveBeenCalledExactlyOnceWith(20);
      expect(mocks.fetchStories).toHaveBeenCalledTimes(status === 200 ? 0 : 1);
      expect(store.commit).toHaveBeenCalledOnce();
      expect(store.recordUsage).toHaveBeenCalledWith(expect.objectContaining({
        providerCallPerformed: true, providerCreditsUsed: status === 200 ? 0 : 5,
      }));
    } finally {
      upstream.mockRestore();
      vi.unstubAllEnvs();
    }
  });

  it("requires a valid fresh Turnstile token before reservation", async () => {
    mocks.verifyTurnstile.mockResolvedValueOnce({ ok: false, status: 403, error: { code: "BOT_VERIFICATION_REQUIRED", message: "Verify" } });
    expect((await POST(request({ username: "nasa" }))).status).toBe(403);
    expect(store.reserveStory).not.toHaveBeenCalled();

    mocks.verifyTurnstile.mockResolvedValueOnce({ ok: true });
    store.claimTurnstileToken.mockResolvedValueOnce(false);
    expect((await POST(request({ username: "nasa", turnstileToken: "replayed" }))).status).toBe(403);
    expect(store.reserveStory).not.toHaveBeenCalled();
  });

  it("uses the anonymous Story action and accepts username, @username, and profile URLs", async () => {
    for (const username of ["nasa", "@NASA", "https://www.instagram.com/NASA/"]) {
      const response = await POST(request({ username, turnstileToken: `token-${username}` }));
      expect(response.status).toBe(200);
    }
    expect(mocks.verifyTurnstile).toHaveBeenCalledWith(expect.anything(), "secret-key", expect.objectContaining({ expectedAction: "anonymous_story_viewer" }));
    expect(mocks.fetchStories).toHaveBeenCalledWith("nasa", expect.any(String));
  });

  it("rejects post URLs without verification or quota work", async () => {
    const response = await POST(request({ username: "https://instagram.com/p/abc", turnstileToken: "token" }));
    expect(response.status).toBe(400);
    expect(mocks.verifyTurnstile).not.toHaveBeenCalled();
    expect(store.reserveStory).not.toHaveBeenCalled();
  });

  it("free active and empty lookups each consume the separate daily Story reservation", async () => {
    await POST(request({ username: "nasa", turnstileToken: "active-token" }));
    mocks.getStories.mockResolvedValueOnce({ response: empty, cacheHit: false, providerCreditsUsed: 0, diagnostics });
    await POST(request({ username: "instagram", turnstileToken: "empty-token" }));
    expect(store.reserveStory).toHaveBeenNthCalledWith(1, expect.objectContaining({ kind: "anonymous" }), expect.any(String), 1);
    expect(store.reserveStory).toHaveBeenNthCalledWith(2, expect.objectContaining({ kind: "anonymous" }), expect.any(String), 1);
    expect(store.commit).toHaveBeenCalledTimes(2);
    expect(store.release).not.toHaveBeenCalled();
    expect(store.recordUsage).toHaveBeenCalledWith(expect.objectContaining({ operation: "story_lookup", credits: 1 }));
  });

  it("rejects a second free Story lookup when the daily reservation is exhausted", async () => {
    store.reserveStory.mockResolvedValueOnce({ ok: false, reason: "limit_reached" });
    const response = await POST(request({ username: "nasa", turnstileToken: "token" }));
    expect(response.status).toBe(429);
    expect(mocks.getStories).not.toHaveBeenCalled();
    expect(store.recordUsage).toHaveBeenCalledWith(expect.objectContaining({ operation: "story_lookup", credits: 0, outcome: "limit_reached" }));
  });

  it("rolls back free quota for 404 and provider failures", async () => {
    mocks.getStories.mockResolvedValueOnce({ response: { ok: false, error: { code: "ACCOUNT_NOT_FOUND", message: "Missing" } }, cacheHit: false, providerCreditsUsed: 0, diagnostics });
    expect((await POST(request({ username: "missing", turnstileToken: "missing-token" }))).status).toBe(404);
    mocks.getStories.mockResolvedValueOnce({ response: { ok: false, error: { code: "PROVIDER_ERROR", message: "Unavailable" } }, cacheHit: false, providerCreditsUsed: null, diagnostics });
    expect((await POST(request({ username: "broken", turnstileToken: "broken-token" }))).status).toBe(502);
    expect(store.release).toHaveBeenCalledTimes(2);
    expect(store.commit).not.toHaveBeenCalled();
  });

  it("paid active lookup atomically reserves and commits 5 credits regardless of Story count", async () => {
    mocks.resolveIdentity.mockResolvedValue({ kind: "account", accountId: "account-id", plan: "plus" });
    store.reserveStory.mockResolvedValue({ ok: true, reservation: { id: "reservation", credits: 5, allocations: [{ grantId: "grant", credits: 5, expiresAt: "2026-11-01T00:00:00.000Z" }] } });
    const response = await POST(request({ username: "nasa", turnstileToken: "token" }));
    expect(response.status).toBe(200);
    expect(store.reserveStory).toHaveBeenCalledWith(expect.objectContaining({ kind: "account" }), expect.any(String), 5);
    expect(store.commit).toHaveBeenCalledTimes(1);
    expect(store.recordUsage).toHaveBeenCalledWith(expect.objectContaining({ operation: "story_lookup", credits: 5 }));
  });

  it.each([
    ["empty", empty, 200],
    ["not found", { ok: false as const, error: { code: "ACCOUNT_NOT_FOUND" as const, message: "Missing" } }, 404],
    ["provider failure", { ok: false as const, error: { code: "PROVIDER_ERROR" as const, message: "Unavailable" } }, 502],
  ])("paid %s releases all 5 reserved credits", async (_label, responsePayload, status) => {
    mocks.resolveIdentity.mockResolvedValue({ kind: "account", accountId: "account-id", plan: "plus" });
    store.reserveStory.mockResolvedValue({ ok: true, reservation: { id: "reservation", credits: 5, allocations: [] } });
    mocks.getStories.mockResolvedValue({ response: responsePayload, cacheHit: false, providerCreditsUsed: null, diagnostics });
    expect((await POST(request({ username: "nasa", turnstileToken: "token" }))).status).toBe(status);
    expect(store.release).toHaveBeenCalledTimes(1);
    expect(store.commit).not.toHaveBeenCalled();
    expect(store.recordUsage).toHaveBeenCalledWith(expect.objectContaining({ credits: 0 }));
  });

  it("returns the paid credit error without calling the provider", async () => {
    mocks.resolveIdentity.mockResolvedValue({ kind: "account", accountId: "account-id", plan: "plus" });
    store.reserveStory.mockResolvedValue({ ok: false, reason: "limit_reached" });
    const response = await POST(request({ username: "nasa", turnstileToken: "token" }));
    expect(response.status).toBe(402);
    expect(mocks.getStories).not.toHaveBeenCalled();
  });

  it("keeps accounting independent from the provider on active and empty cache hits", async () => {
    mocks.resolveIdentity.mockResolvedValue({ kind: "account", accountId: "account-id", plan: "plus" });
    store.reserveStory.mockResolvedValue({ ok: true, reservation: { id: "reservation", credits: 5, allocations: [] } });
    mocks.getStories.mockResolvedValueOnce({ response: active, cacheHit: true, providerCreditsUsed: 0, diagnostics });
    await POST(request({ username: "nasa", turnstileToken: "active-token" }));
    mocks.getStories.mockResolvedValueOnce({ response: empty, cacheHit: true, providerCreditsUsed: 0, diagnostics });
    await POST(request({ username: "instagram", turnstileToken: "empty-token" }));
    expect(store.commit).toHaveBeenCalledTimes(1);
    expect(store.release).toHaveBeenCalledTimes(1);
    expect(store.recordUsage).toHaveBeenCalledWith(expect.objectContaining({ cacheHit: true, credits: 5, providerCallPerformed: false }));
    expect(store.recordUsage).toHaveBeenCalledWith(expect.objectContaining({ cacheHit: true, credits: 0, providerCallPerformed: false }));
  });

  it("a free cache hit still commits the daily Story lookup", async () => {
    mocks.getStories.mockResolvedValue({ response: active, cacheHit: true, providerCreditsUsed: 0, diagnostics });
    await POST(request({ username: "nasa", turnstileToken: "token" }));
    expect(store.commit).toHaveBeenCalledTimes(1);
    expect(store.recordUsage).toHaveBeenCalledWith(expect.objectContaining({ cacheHit: true, credits: 1 }));
  });
});
