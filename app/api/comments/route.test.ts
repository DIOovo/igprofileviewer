import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createCommentsPageToken } from "@/lib/comments/pagination";

const mocks = vi.hoisted(() => ({
  createCache: vi.fn(),
  createStore: vi.fn(),
  resolveIdentity: vi.fn(),
  getPage: vi.fn(),
  fetchComments: vi.fn(),
  verifyTurnstile: vi.fn(),
}));

vi.mock("@/lib/comments/cache", async () => {
  const actual = await vi.importActual<typeof import("@/lib/comments/cache")>("@/lib/comments/cache");
  return { ...actual, createCommentsCacheFromEnv: mocks.createCache };
});
vi.mock("@/lib/comments/service", () => ({ getCommentsPageWithCache: mocks.getPage }));
vi.mock("@/lib/comments/socialcrawl", () => ({ fetchSocialCrawlComments: mocks.fetchComments }));
vi.mock("@/lib/entitlements/identity", () => ({ resolveAuthenticatedBillingIdentity: mocks.resolveIdentity }));
vi.mock("@/lib/entitlements/store", () => ({ createEntitlementStoreFromEnv: mocks.createStore }));
vi.mock("@/lib/security/turnstile", () => ({ verifyTurnstileToken: mocks.verifyTurnstile }));

import { POST } from "./route";

const accountId = "11111111-1111-4111-8111-111111111111";
const operationId = "22222222-2222-4222-8222-222222222222";
const comment = {
  id: "comment-1",
  text: "Public comment",
  url: null,
  author: { username: "public-user", displayName: null, avatarUrl: null, verified: false },
  publishedAt: "2026-10-29T10:00:00Z",
  likeCount: 2,
  replyCount: 1,
  likedByCreator: false,
};
const page = {
  postUrl: "https://www.instagram.com/p/ABC/",
  sort: "top" as const,
  comments: [comment],
  total: 20,
  nextCursor: "cursor-2",
  hasMore: true,
};

function request(body: Record<string, unknown>) {
  return new Request("http://localhost/api/comments", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.5" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/comments", () => {
  const cache = {
    getOperationResponse: vi.fn(),
    setOperationResponse: vi.fn(),
  };
  const store = {
    claimTurnstileToken: vi.fn(),
    incrementBaseRate: vi.fn(),
    claimCommentFreeAttempt: vi.fn(),
    releaseCommentFreeAttempt: vi.fn(),
    claimCommentFreeProviderCall: vi.fn(),
    reserve: vi.fn(),
    commit: vi.fn(),
    release: vi.fn(),
    recordUsage: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("SOCIALCRAWL_API_KEY", "provider-key");
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "site-key");
    vi.stubEnv("TURNSTILE_SECRET_KEY", "turnstile-secret");
    vi.stubEnv("ENTITLEMENT_HASH_SECRET", "entitlement-secret");
    mocks.createCache.mockReturnValue(cache);
    mocks.createStore.mockReturnValue(store);
    mocks.resolveIdentity.mockResolvedValue({ kind: "account", accountId, plan: "plus" });
    mocks.verifyTurnstile.mockResolvedValue({ ok: true });
    cache.getOperationResponse.mockResolvedValue(null);
    cache.setOperationResponse.mockResolvedValue(undefined);
    store.claimTurnstileToken.mockResolvedValue(true);
    store.incrementBaseRate.mockResolvedValue(1);
    store.claimCommentFreeAttempt.mockResolvedValue({
      ok: true,
      reservation: { accountKey: "account-key", ipKey: "ip-key", requestId: operationId },
    });
    store.releaseCommentFreeAttempt.mockResolvedValue(undefined);
    store.claimCommentFreeProviderCall.mockResolvedValue(true);
    store.reserve.mockResolvedValue({
      ok: true,
      reservation: { id: randomUUID(), credits: 5, allocations: [] },
    });
    store.commit.mockResolvedValue(undefined);
    store.release.mockResolvedValue(undefined);
    store.recordUsage.mockResolvedValue(undefined);
    mocks.getPage.mockResolvedValue({
      ok: true,
      page,
      cacheHit: false,
      providerCreditsUsed: 5,
    });
  });

  it("requires a signed-in ScanInsta account before verification or provider work", async () => {
    mocks.resolveIdentity.mockResolvedValue(null);
    const response = await POST(request({
      input: "https://www.instagram.com/p/ABC/",
      sort: "top",
      operationId,
      turnstileToken: "token",
    }));
    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ ok: false, error: { code: "AUTH_REQUIRED" } });
    expect(mocks.verifyTurnstile).not.toHaveBeenCalled();
    expect(store.reserve).not.toHaveBeenCalled();
  });

  it("reserves and commits five Credits for a successful first page", async () => {
    const response = await POST(request({
      input: "https://www.instagram.com/p/ABC/",
      sort: "top",
      operationId,
      turnstileToken: "token",
    }));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toMatchObject({
      ok: true,
      sort: "top",
      comments: [comment],
      page: 1,
      hasMore: true,
    });
    expect(body.nextPageToken).toEqual(expect.any(String));
    expect(store.reserve).toHaveBeenCalledWith(expect.objectContaining({ accountId }), operationId, 5);
    expect(store.commit).toHaveBeenCalledTimes(1);
    expect(store.recordUsage).toHaveBeenCalledWith(expect.objectContaining({
      requestId: operationId,
      operation: "post_comments_lookup",
      credits: 5,
      providerCreditsUsed: 5,
    }));
  });

  it("uses the daily free attempt for the first page without reserving Credits", async () => {
    mocks.fetchComments.mockResolvedValue({ ok: true, page, providerCreditsUsed: 5 });
    mocks.getPage.mockImplementationOnce(async (_shortcode, _sort, _cursor, dependencies) => {
      const provider = await dependencies.fetchPage();
      return provider.ok
        ? { ...provider, cacheHit: false }
        : { ...provider, cacheHit: false };
    });

    const response = await POST(request({
      input: "https://www.instagram.com/p/ABC/",
      sort: "top",
      billingMode: "free",
      operationId,
      turnstileToken: "token",
    }));

    expect(response.status).toBe(200);
    expect(store.claimCommentFreeAttempt).toHaveBeenCalledWith(accountId, expect.any(String), operationId);
    expect(store.claimCommentFreeProviderCall).toHaveBeenCalledWith(100);
    expect(store.reserve).not.toHaveBeenCalled();
    expect(store.commit).not.toHaveBeenCalled();
    expect(store.recordUsage).toHaveBeenCalledWith(expect.objectContaining({
      credits: 0,
      cacheHit: false,
      providerCallPerformed: true,
      providerCreditsUsed: 5,
      outcome: "success",
    }));
  });

  it("does not spend the global provider budget for a free Redis-cache hit", async () => {
    mocks.getPage.mockResolvedValueOnce({
      ok: true,
      page,
      cacheHit: true,
      providerCreditsUsed: 0,
    });
    await POST(request({
      input: "https://www.instagram.com/p/ABC/",
      sort: "recent",
      billingMode: "free",
      operationId,
      turnstileToken: "token",
    }));
    expect(store.claimCommentFreeAttempt).toHaveBeenCalledTimes(1);
    expect(store.claimCommentFreeProviderCall).not.toHaveBeenCalled();
    expect(store.recordUsage).toHaveBeenCalledWith(expect.objectContaining({
      credits: 0,
      cacheHit: true,
      providerCallPerformed: false,
      providerCreditsUsed: 0,
    }));
  });

  it("requires an explicit Credits retry after the account or IP daily free attempt is used", async () => {
    store.claimCommentFreeAttempt.mockResolvedValueOnce({ ok: false, reason: "account_limit" });
    const denied = await POST(request({
      input: "https://www.instagram.com/p/ABC/",
      sort: "top",
      billingMode: "free",
      operationId,
      turnstileToken: "token",
    }));
    expect(denied.status).toBe(429);
    expect(await denied.json()).toMatchObject({
      ok: false,
      error: { code: "FREE_COMMENT_DAILY_LIMIT_REACHED" },
    });
    expect(store.reserve).not.toHaveBeenCalled();
    expect(mocks.getPage).not.toHaveBeenCalled();

    const paidOperationId = "44444444-4444-4444-8444-444444444444";
    await POST(request({
      input: "https://www.instagram.com/p/ABC/",
      sort: "recent",
      billingMode: "credits",
      operationId: paidOperationId,
      turnstileToken: "fresh-token",
    }));
    expect(store.reserve).toHaveBeenCalledWith(expect.objectContaining({ accountId }), paidOperationId, 5);
  });

  it("shares the same free allowance when switching from Top to Recent", async () => {
    store.claimCommentFreeAttempt
      .mockResolvedValueOnce({
        ok: true,
        reservation: { accountKey: "account-key", ipKey: "ip-key", requestId: operationId },
      })
      .mockResolvedValueOnce({ ok: false, reason: "account_limit" });
    await POST(request({
      input: "https://www.instagram.com/p/ABC/",
      sort: "top",
      billingMode: "free",
      operationId,
      turnstileToken: "token-a",
    }));
    const response = await POST(request({
      input: "https://www.instagram.com/p/XYZ/",
      sort: "recent",
      billingMode: "free",
      operationId: "55555555-5555-4555-8555-555555555555",
      turnstileToken: "token-b",
    }));
    expect(response.status).toBe(429);
    expect(mocks.getPage).toHaveBeenCalledTimes(1);
  });

  it("atomically refuses a free cache miss after the global budget and releases its daily claim", async () => {
    store.claimCommentFreeProviderCall.mockResolvedValueOnce(false);
    mocks.getPage.mockImplementationOnce(async (_shortcode, _sort, _cursor, dependencies) => ({
      ...(await dependencies.fetchPage()),
      cacheHit: false,
    }));
    const response = await POST(request({
      input: "https://www.instagram.com/p/ABC/",
      sort: "top",
      billingMode: "free",
      operationId,
      turnstileToken: "token",
    }));
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({
      ok: false,
      error: { code: "FREE_COMMENT_BUDGET_REACHED" },
    });
    expect(store.releaseCommentFreeAttempt).toHaveBeenCalledTimes(1);
    expect(mocks.fetchComments).not.toHaveBeenCalled();
    expect(store.recordUsage).toHaveBeenCalledWith(expect.objectContaining({
      credits: 0,
      providerCallPerformed: false,
      providerCreditsUsed: 0,
      outcome: "limit_reached",
    }));
  });

  it("fails closed when Redis cannot claim a free attempt", async () => {
    store.claimCommentFreeAttempt.mockRejectedValueOnce(new Error("redis unavailable"));
    const response = await POST(request({
      input: "https://www.instagram.com/p/ABC/",
      sort: "top",
      billingMode: "free",
      operationId,
      turnstileToken: "token",
    }));
    expect(response.status).toBe(500);
    expect(mocks.getPage).not.toHaveBeenCalled();
    expect(store.reserve).not.toHaveBeenCalled();
    expect(mocks.fetchComments).not.toHaveBeenCalled();
  });

  it("charges the same five site Credits on a provider-cache hit", async () => {
    mocks.getPage.mockResolvedValue({ ok: true, page, cacheHit: true, providerCreditsUsed: 0 });
    await POST(request({
      input: "https://www.instagram.com/p/ABC/",
      sort: "top",
      operationId,
      turnstileToken: "token",
    }));
    expect(store.commit).toHaveBeenCalledTimes(1);
    expect(store.recordUsage).toHaveBeenCalledWith(expect.objectContaining({
      credits: 5,
      cacheHit: true,
      providerCallPerformed: false,
      providerCreditsUsed: 0,
    }));
  });

  it("releases Credits when the provider fails", async () => {
    mocks.getPage.mockResolvedValue({
      ok: false,
      error: { code: "UPSTREAM_UNAVAILABLE", message: "Unavailable" },
      cacheHit: false,
      providerCreditsUsed: 0,
    });
    const response = await POST(request({
      input: "https://www.instagram.com/p/ABC/",
      sort: "recent",
      operationId,
      turnstileToken: "token",
    }));
    expect(response.status).toBe(503);
    expect(store.release).toHaveBeenCalledTimes(1);
    expect(store.commit).not.toHaveBeenCalled();
    expect(cache.setOperationResponse).toHaveBeenCalledWith(
      expect.stringContaining(operationId),
      expect.objectContaining({ ok: false }),
      1200,
    );
  });

  it("does not reserve or deduct Credits when a free Provider call fails", async () => {
    mocks.fetchComments.mockResolvedValueOnce({
      ok: false,
      error: { code: "UPSTREAM_UNAVAILABLE", message: "Unavailable" },
      providerCreditsUsed: 5,
    });
    mocks.getPage.mockImplementationOnce(async (_shortcode, _sort, _cursor, dependencies) => ({
      ...(await dependencies.fetchPage()),
      cacheHit: false,
    }));
    const response = await POST(request({
      input: "https://www.instagram.com/p/ABC/",
      sort: "top",
      billingMode: "free",
      operationId,
      turnstileToken: "token",
    }));
    expect(response.status).toBe(503);
    expect(store.reserve).not.toHaveBeenCalled();
    expect(store.commit).not.toHaveBeenCalled();
    expect(store.release).not.toHaveBeenCalled();
    expect(store.releaseCommentFreeAttempt).not.toHaveBeenCalled();
    expect(store.recordUsage).toHaveBeenCalledWith(expect.objectContaining({
      credits: 0,
      providerCallPerformed: true,
      providerCreditsUsed: 5,
      outcome: "provider_error",
    }));
  });

  it("does not charge an empty page", async () => {
    mocks.getPage.mockResolvedValue({
      ok: true,
      page: { ...page, comments: [], nextCursor: null, hasMore: false },
      cacheHit: false,
      providerCreditsUsed: 0,
    });
    const response = await POST(request({
      input: "https://www.instagram.com/p/ABC/",
      sort: "top",
      operationId,
      turnstileToken: "token",
    }));
    expect(response.status).toBe(200);
    expect(store.release).toHaveBeenCalledTimes(1);
    expect(store.recordUsage).toHaveBeenCalledWith(expect.objectContaining({ credits: 0 }));
  });

  it("enforces page three as the server-side session limit", async () => {
    const pageToken = createCommentsPageToken({
      accountId,
      postUrl: "https://www.instagram.com/p/ABC/",
      shortcode: "ABC",
      sort: "recent",
      cursor: "cursor-3",
      page: 3,
      operationId: "33333333-3333-4333-8333-333333333333",
      seenCommentIds: [],
    }, "entitlement-secret");
    mocks.getPage.mockResolvedValue({
      ok: true,
      page: { ...page, sort: "recent", nextCursor: "cursor-4", hasMore: true },
      cacheHit: false,
      providerCreditsUsed: 5,
    });
    const response = await POST(request({ pageToken, turnstileToken: "token" }));
    const body = await response.json();
    expect(body).toMatchObject({ ok: true, page: 3, hasMore: false, nextPageToken: null });
    expect(mocks.getPage).toHaveBeenCalledWith(
      "ABC",
      "recent",
      "cursor-3",
      expect.any(Object),
    );
    expect(store.claimCommentFreeAttempt).not.toHaveBeenCalled();
    expect(store.reserve).toHaveBeenCalledWith(expect.objectContaining({ accountId }), expect.any(String), 5);
  });

  it("replays a completed operation without another verification, reservation or provider call", async () => {
    const prior = {
      ok: true as const,
      postUrl: page.postUrl,
      sort: "top" as const,
      comments: [comment],
      total: 20,
      page: 1,
      hasMore: false,
      nextPageToken: null,
    };
    cache.getOperationResponse.mockResolvedValue(prior);
    const response = await POST(request({
      input: "https://www.instagram.com/p/ABC/",
      sort: "top",
      operationId,
      turnstileToken: "already-used",
    }));
    expect(await response.json()).toEqual(prior);
    expect(mocks.verifyTurnstile).not.toHaveBeenCalled();
    expect(store.reserve).not.toHaveBeenCalled();
    expect(mocks.getPage).not.toHaveBeenCalled();
  });
});
