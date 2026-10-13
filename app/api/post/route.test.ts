import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createStore: vi.fn(),
  resolveIdentity: vi.fn(),
  createCache: vi.fn(),
  getPostWithCache: vi.fn(),
  fetchPost: vi.fn(),
  verifyTurnstile: vi.fn(),
}));

vi.mock("@/lib/entitlements/store", () => ({ createEntitlementStoreFromEnv: mocks.createStore }));
vi.mock("@/lib/entitlements/identity", () => ({ resolveBillingIdentity: mocks.resolveIdentity }));
vi.mock("@/lib/feature-flags", () => ({ isFreeTierEnabled: () => Promise.resolve(true) }));
vi.mock("@/lib/post/cache", () => ({ createPostCacheFromEnv: mocks.createCache }));
vi.mock("@/lib/post/service", () => ({ getPostWithCache: mocks.getPostWithCache }));
vi.mock("@/lib/post/socialcrawl", () => ({ fetchSocialCrawlPost: mocks.fetchPost }));
vi.mock("@/lib/security/turnstile", () => ({ verifyTurnstileToken: mocks.verifyTurnstile }));

import { POST } from "./route";

const post = {
  id: "1", url: "https://www.instagram.com/p/ABC123/", caption: "Caption",
  thumbnailUrl: "https://scontent.cdninstagram.com/v/a.jpg", mediaUrl: null,
  mediaType: "image" as const, authorUsername: "nasa", authorDisplayName: "NASA",
  publishedAt: "2026-01-01T00:00:00Z", likeCount: 10, commentCount: 2,
};

function request(input = "https://www.instagram.com/p/ABC123/") {
  return new Request("http://localhost/api/post", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.5" },
    body: JSON.stringify({ input, turnstileToken: "token" }),
  });
}

describe("POST /api/post", () => {
  const store = {
    claimTurnstileToken: vi.fn(), incrementBaseRate: vi.fn(), reserve: vi.fn(),
    commit: vi.fn(), release: vi.fn(), recordUsage: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("SOCIALCRAWL_API_KEY", "provider-key");
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "site-key");
    vi.stubEnv("TURNSTILE_SECRET_KEY", "secret-key");
    mocks.createStore.mockReturnValue(store);
    mocks.createCache.mockReturnValue({});
    mocks.resolveIdentity.mockResolvedValue({ kind: "anonymous", identityHash: "identity", plan: "free" });
    mocks.verifyTurnstile.mockResolvedValue({ ok: true });
    store.claimTurnstileToken.mockResolvedValue(true);
    store.incrementBaseRate.mockResolvedValue(1);
    store.reserve.mockResolvedValue({ ok: true, reservation: { id: "free:req", credits: 1, allocations: [] } });
    store.commit.mockResolvedValue(undefined);
    store.release.mockResolvedValue(undefined);
    store.recordUsage.mockResolvedValue(undefined);
    mocks.fetchPost.mockResolvedValue({ ok: true, post });
    mocks.getPostWithCache.mockImplementation(async (_shortcode, dependencies) => ({ response: await dependencies.fetchPost(), cacheHit: false }));
  });

  it("rejects an invalid or profile URL before verification and provider work", async () => {
    const response = await POST(request("https://www.instagram.com/nasa/"));
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ ok: false, error: { code: "INVALID_POST_URL" } });
    expect(mocks.verifyTurnstile).not.toHaveBeenCalled();
    expect(mocks.fetchPost).not.toHaveBeenCalled();
  });

  it("returns a public post and commits one shared lookup reservation", async () => {
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, post });
    expect(store.reserve).toHaveBeenCalledWith(expect.objectContaining({ kind: "anonymous" }), expect.any(String), 1);
    expect(store.commit).toHaveBeenCalledTimes(1);
    expect(store.recordUsage).toHaveBeenCalledWith(expect.objectContaining({ operation: "post_lookup", credits: 1 }));
  });

  it.each([
    ["PRIVATE_OR_UNAVAILABLE", 403],
    ["DELETED", 404],
  ])("preserves %s business errors", async (code, status) => {
    mocks.fetchPost.mockResolvedValue({ ok: false, error: { code, message: "Unavailable" } });
    const response = await POST(request());
    expect(response.status).toBe(status);
    expect(await response.json()).toMatchObject({ ok: false, error: { code } });
    expect(store.commit).toHaveBeenCalledTimes(1);
  });

  it("releases reserved credit on provider failure", async () => {
    mocks.fetchPost.mockResolvedValue({ ok: false, error: { code: "UPSTREAM_UNAVAILABLE", message: "Provider unavailable" } });
    const response = await POST(request());
    expect(response.status).toBe(503);
    expect(store.release).toHaveBeenCalledTimes(1);
    expect(store.recordUsage).toHaveBeenCalledWith(expect.objectContaining({ credits: 0, outcome: "provider_error" }));
  });

  it("returns the shared free limit without calling the provider", async () => {
    store.reserve.mockResolvedValue({ ok: false, reason: "limit_reached" });
    const response = await POST(request());
    expect(response.status).toBe(429);
    expect(await response.json()).toMatchObject({ ok: false, error: { code: "FREE_DAILY_LIMIT_REACHED", pricingUrl: "/pricing" } });
    expect(mocks.getPostWithCache).not.toHaveBeenCalled();
    expect(mocks.fetchPost).not.toHaveBeenCalled();
  });
});
