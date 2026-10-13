import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createStore: vi.fn(),
  resolveIdentity: vi.fn(),
  createCache: vi.fn(),
  getList: vi.fn(),
  getDetail: vi.fn(),
  fetchList: vi.fn(),
  fetchDetail: vi.fn(),
  verifyTurnstile: vi.fn(),
}));

vi.mock("@/lib/entitlements/store", () => ({ createEntitlementStoreFromEnv: mocks.createStore }));
vi.mock("@/lib/entitlements/identity", () => ({ resolveBillingIdentity: mocks.resolveIdentity }));
vi.mock("@/lib/feature-flags", () => ({ isFreeTierEnabled: () => Promise.resolve(true) }));
vi.mock("@/lib/highlights/cache", () => ({ createHighlightsCacheFromEnv: mocks.createCache }));
vi.mock("@/lib/highlights/service", () => ({ getHighlightsListWithCache: mocks.getList, getHighlightDetailWithCache: mocks.getDetail }));
vi.mock("@/lib/highlights/socialcrawl", () => ({ fetchSocialCrawlHighlightsList: mocks.fetchList, fetchSocialCrawlHighlightDetail: mocks.fetchDetail }));
vi.mock("@/lib/security/turnstile", () => ({ verifyTurnstileToken: mocks.verifyTurnstile }));

import { POST as listPOST } from "./route";
import { POST as detailPOST } from "./detail/route";

const listResult = { ok: true as const, username: "nasa", highlights: [{ id: "123", title: "Space", coverUrl: null, itemCount: 2 }] };
const detailResult = { ok: true as const, highlightId: "123", items: [{ id: "story", mediaUrl: null, thumbnailUrl: null, mediaType: "image" as const, publishedAt: null, durationSeconds: null, caption: null, authorUsername: "nasa", authorDisplayName: null, authorAvatarUrl: null, authorVerified: true }] };

function request(path: string, body: object) {
  return new Request(`http://localhost${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.5" },
    body: JSON.stringify(body),
  });
}

describe("Highlights lookup routes", () => {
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
    mocks.resolveIdentity.mockResolvedValue({ kind: "anonymous", identityHash: "same-free-identity", plan: "free" });
    mocks.verifyTurnstile.mockResolvedValue({ ok: true });
    store.claimTurnstileToken.mockResolvedValue(true);
    store.incrementBaseRate.mockResolvedValue(1);
    store.reserve.mockResolvedValue({ ok: true, reservation: { id: "free:req", credits: 1, allocations: [] } });
    store.commit.mockResolvedValue(undefined);
    store.release.mockResolvedValue(undefined);
    store.recordUsage.mockResolvedValue(undefined);
    mocks.fetchList.mockResolvedValue(listResult);
    mocks.fetchDetail.mockResolvedValue(detailResult);
    mocks.getList.mockImplementation(async (_target, dependencies) => ({ response: await dependencies.fetchList(), cacheHit: false }));
    mocks.getDetail.mockImplementation(async (_target, dependencies) => ({ response: await dependencies.fetchDetail(), cacheHit: false }));
  });

  it("validates and normalizes a username before any protected work", async () => {
    const invalid = await listPOST(request("/api/highlights", { input: "bad name", turnstileToken: "list-token" }));
    expect(invalid.status).toBe(400);
    expect(mocks.verifyTurnstile).not.toHaveBeenCalled();
    const valid = await listPOST(request("/api/highlights", { input: "https://instagram.com/NASA/", turnstileToken: "list-token" }));
    expect(valid.status).toBe(200);
    expect(mocks.fetchList).toHaveBeenCalledWith("nasa", expect.any(String));
  });

  it("charges list and detail through the shared quota store with separate operations", async () => {
    await listPOST(request("/api/highlights", { input: "nasa", turnstileToken: "list-token" }));
    await detailPOST(request("/api/highlights/detail", { highlightId: "123", turnstileToken: "detail-token" }));
    expect(store.reserve).toHaveBeenCalledTimes(2);
    expect(store.reserve).toHaveBeenNthCalledWith(1, expect.objectContaining({ identityHash: "same-free-identity" }), expect.any(String), 1);
    expect(store.reserve).toHaveBeenNthCalledWith(2, expect.objectContaining({ identityHash: "same-free-identity" }), expect.any(String), 1);
    expect(store.recordUsage).toHaveBeenCalledWith(expect.objectContaining({ operation: "highlights_list_lookup", credits: 1 }));
    expect(store.recordUsage).toHaveBeenCalledWith(expect.objectContaining({ operation: "highlight_detail_lookup", credits: 1 }));
  });

  it("requires distinct fresh Turnstile actions and claims both tokens", async () => {
    await listPOST(request("/api/highlights", { input: "nasa", turnstileToken: "list-token" }));
    await detailPOST(request("/api/highlights/detail", { highlightId: "123", turnstileToken: "detail-token" }));
    expect(mocks.verifyTurnstile).toHaveBeenNthCalledWith(1, "list-token", "secret-key", expect.objectContaining({ expectedAction: "highlights_viewer" }));
    expect(mocks.verifyTurnstile).toHaveBeenNthCalledWith(2, "detail-token", "secret-key", expect.objectContaining({ expectedAction: "highlight_detail" }));
    expect(store.claimTurnstileToken).toHaveBeenCalledTimes(2);
  });

  it("returns no-highlights and private errors as completed business lookups", async () => {
    mocks.fetchList.mockResolvedValueOnce({ ok: false, error: { code: "NO_HIGHLIGHTS", message: "No public highlights found." } });
    expect((await listPOST(request("/api/highlights", { input: "empty", turnstileToken: "one" }))).status).toBe(404);
    mocks.fetchList.mockResolvedValueOnce({ ok: false, error: { code: "PRIVATE_OR_UNAVAILABLE", message: "Private or unavailable account." } });
    expect((await listPOST(request("/api/highlights", { input: "private", turnstileToken: "two" }))).status).toBe(403);
    expect(store.commit).toHaveBeenCalledTimes(2);
  });

  it("returns unavailable detail as a completed business lookup", async () => {
    mocks.fetchDetail.mockResolvedValue({ ok: false, error: { code: "HIGHLIGHT_UNAVAILABLE", message: "This highlight is no longer available." } });
    const response = await detailPOST(request("/api/highlights/detail", { highlightId: "123", turnstileToken: "detail-token" }));
    expect(response.status).toBe(404);
    expect(store.commit).toHaveBeenCalledTimes(1);
  });

  it("releases a reservation when either lookup has a provider failure", async () => {
    mocks.fetchList.mockResolvedValue({ ok: false, error: { code: "UPSTREAM_UNAVAILABLE", message: "Unavailable" } });
    await listPOST(request("/api/highlights", { input: "nasa", turnstileToken: "list-token" }));
    mocks.fetchDetail.mockResolvedValue({ ok: false, error: { code: "PROVIDER_ERROR", message: "Unavailable" } });
    await detailPOST(request("/api/highlights/detail", { highlightId: "123", turnstileToken: "detail-token" }));
    expect(store.release).toHaveBeenCalledTimes(2);
    expect(store.commit).not.toHaveBeenCalled();
    expect(store.recordUsage).toHaveBeenCalledWith(expect.objectContaining({ credits: 0, outcome: "provider_error" }));
  });

  it("records cache hits without marking a provider call", async () => {
    mocks.getList.mockResolvedValue({ response: listResult, cacheHit: true });
    await listPOST(request("/api/highlights", { input: "nasa", turnstileToken: "list-token" }));
    expect(mocks.fetchList).not.toHaveBeenCalled();
    expect(store.recordUsage).toHaveBeenCalledWith(expect.objectContaining({ cacheHit: true, providerCallPerformed: false, providerCreditsUsed: 0 }));
  });
});
