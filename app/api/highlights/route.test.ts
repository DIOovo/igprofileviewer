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
const PASS_OPERATION_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const passReservation = {
  id: "pass-reservation", credits: 0, allocations: [],
  paymentMethod: "pass" as const, leaseToken: "pass-lease",
};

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
    reservePass: vi.fn(), prepareHighlightsPass: vi.fn(), claimHighlightPass: vi.fn(),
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
    store.reservePass.mockResolvedValue({ ok: true, reservation: passReservation });
    store.prepareHighlightsPass.mockResolvedValue(undefined);
    store.claimHighlightPass.mockResolvedValue({ ok: true, reservation: passReservation, replay: false });
    store.commit.mockResolvedValue(undefined);
    store.release.mockResolvedValue(undefined);
    store.recordUsage.mockResolvedValue(undefined);
    mocks.fetchList.mockResolvedValue({ response: listResult, providerCreditsUsed: null });
    mocks.fetchDetail.mockResolvedValue({ response: detailResult, providerCreditsUsed: null });
    mocks.getList.mockImplementation(async (_target, dependencies) => ({ ...(await dependencies.fetchList()), cacheHit: false }));
    mocks.getDetail.mockImplementation(async (_target, dependencies) => ({ ...(await dependencies.fetchDetail()), cacheHit: false }));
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
    mocks.fetchList.mockResolvedValueOnce({ response: { ok: false, error: { code: "NO_HIGHLIGHTS", message: "No public highlights found." } }, providerCreditsUsed: null });
    expect((await listPOST(request("/api/highlights", { input: "empty", turnstileToken: "one" }))).status).toBe(404);
    mocks.fetchList.mockResolvedValueOnce({ response: { ok: false, error: { code: "PRIVATE_OR_UNAVAILABLE", message: "Private or unavailable account." } }, providerCreditsUsed: null });
    expect((await listPOST(request("/api/highlights", { input: "private", turnstileToken: "two" }))).status).toBe(403);
    expect(store.commit).toHaveBeenCalledTimes(2);
  });

  it("returns unavailable detail as a completed business lookup", async () => {
    mocks.fetchDetail.mockResolvedValue({ response: { ok: false, error: { code: "HIGHLIGHT_UNAVAILABLE", message: "This highlight is no longer available." } }, providerCreditsUsed: null });
    const response = await detailPOST(request("/api/highlights/detail", { highlightId: "123", turnstileToken: "detail-token" }));
    expect(response.status).toBe(404);
    expect(store.commit).toHaveBeenCalledTimes(1);
  });

  it("releases a reservation when either lookup has a provider failure", async () => {
    mocks.fetchList.mockResolvedValue({ response: { ok: false, error: { code: "UPSTREAM_UNAVAILABLE", message: "Unavailable" } }, providerCreditsUsed: null });
    await listPOST(request("/api/highlights", { input: "nasa", turnstileToken: "list-token" }));
    mocks.fetchDetail.mockResolvedValue({ response: { ok: false, error: { code: "PROVIDER_ERROR", message: "Unavailable" } }, providerCreditsUsed: null });
    await detailPOST(request("/api/highlights/detail", { highlightId: "123", turnstileToken: "detail-token" }));
    expect(store.release).toHaveBeenCalledTimes(2);
    expect(store.commit).not.toHaveBeenCalled();
    expect(store.recordUsage).toHaveBeenCalledWith(expect.objectContaining({ credits: 0, outcome: "provider_error", providerCreditsUsed: null }));
  });

  it("records cache hits without marking a provider call", async () => {
    mocks.getList.mockResolvedValue({ response: listResult, cacheHit: true, providerCreditsUsed: 0 });
    await listPOST(request("/api/highlights", { input: "nasa", turnstileToken: "list-token" }));
    expect(mocks.fetchList).not.toHaveBeenCalled();
    expect(store.recordUsage).toHaveBeenCalledWith(expect.objectContaining({ cacheHit: true, providerCallPerformed: false, providerCreditsUsed: 0 }));
  });

  it("holds one Pass after a successful list and commits it after the first successful detail", async () => {
    mocks.resolveIdentity.mockResolvedValue({ kind: "account", accountId: "account", plan: "free" });
    const list = await listPOST(request("/api/highlights", {
      input: "nasa", turnstileToken: "list-token", paymentMethod: "pass", operationId: PASS_OPERATION_ID,
    }));
    expect(list.status).toBe(200);
    expect(store.reservePass).toHaveBeenCalledWith(
      "account", PASS_OPERATION_ID, "highlights_list_lookup", expect.stringMatching(/^[a-f0-9]{64}$/),
    );
    expect(store.prepareHighlightsPass).toHaveBeenCalledWith(
      passReservation, [expect.stringMatching(/^[a-f0-9]{64}$/)],
    );
    expect(store.commit).not.toHaveBeenCalled();
    expect(store.release).not.toHaveBeenCalled();

    const detail = await detailPOST(request("/api/highlights/detail", {
      highlightId: "123", username: "nasa", turnstileToken: "detail-token",
      paymentMethod: "pass", operationId: PASS_OPERATION_ID,
    }));
    expect(detail.status).toBe(200);
    expect(store.claimHighlightPass).toHaveBeenCalledWith(
      "account", PASS_OPERATION_ID,
      expect.stringMatching(/^[a-f0-9]{64}$/),
      expect.stringMatching(/^[a-f0-9]{64}$/),
    );
    expect(store.commit).toHaveBeenCalledTimes(1);
    expect(store.commit).toHaveBeenCalledWith(passReservation);
    expect(store.reserve).not.toHaveBeenCalled();
  });

  it("releases a Pass when the list is empty or fails", async () => {
    mocks.resolveIdentity.mockResolvedValue({ kind: "account", accountId: "account", plan: "free" });
    mocks.fetchList.mockResolvedValueOnce({ response: { ok: false, error: { code: "NO_HIGHLIGHTS", message: "No highlights." } }, providerCreditsUsed: null });
    await listPOST(request("/api/highlights", {
      input: "nasa", turnstileToken: "one", paymentMethod: "pass", operationId: PASS_OPERATION_ID,
    }));
    mocks.fetchList.mockResolvedValueOnce({ response: { ok: false, error: { code: "UPSTREAM_UNAVAILABLE", message: "Unavailable" } }, providerCreditsUsed: null });
    await listPOST(request("/api/highlights", {
      input: "nasa", turnstileToken: "two", paymentMethod: "pass", operationId: PASS_OPERATION_ID,
    }));
    expect(store.release).toHaveBeenCalledTimes(2);
    expect(store.commit).not.toHaveBeenCalled();
    expect(store.prepareHighlightsPass).not.toHaveBeenCalled();
  });

  it("releases the held Pass when detail fails", async () => {
    mocks.resolveIdentity.mockResolvedValue({ kind: "account", accountId: "account", plan: "free" });
    mocks.fetchDetail.mockResolvedValue({ response: { ok: false, error: { code: "HIGHLIGHT_UNAVAILABLE", message: "Unavailable" } }, providerCreditsUsed: null });
    const response = await detailPOST(request("/api/highlights/detail", {
      highlightId: "123", username: "nasa", turnstileToken: "detail-token",
      paymentMethod: "pass", operationId: PASS_OPERATION_ID,
    }));
    expect(response.status).toBe(404);
    expect(store.release).toHaveBeenCalledWith(passReservation);
    expect(store.commit).not.toHaveBeenCalled();
  });

  it("replays the same committed detail without committing or reserving again", async () => {
    mocks.resolveIdentity.mockResolvedValue({ kind: "account", accountId: "account", plan: "free" });
    store.claimHighlightPass.mockResolvedValue({ ok: true, reservation: { ...passReservation, leaseToken: undefined }, replay: true });
    const response = await detailPOST(request("/api/highlights/detail", {
      highlightId: "123", username: "nasa", turnstileToken: "detail-token",
      paymentMethod: "pass", operationId: PASS_OPERATION_ID,
    }));
    expect(response.status).toBe(200);
    expect(store.commit).not.toHaveBeenCalled();
    expect(store.release).not.toHaveBeenCalled();
    expect(store.reservePass).not.toHaveBeenCalled();
  });

  it.each([
    ["different_detail", "Viewing another Highlight requires a new Pass"],
    ["operation_in_progress", "already being opened"],
    ["expired", "reservation expired"],
    ["unauthorized", "not part of the reserved Pass task"],
  ] as const)("rejects unsafe detail claim %s before provider work", async (reason, message) => {
    mocks.resolveIdentity.mockResolvedValue({ kind: "account", accountId: "account", plan: "free" });
    store.claimHighlightPass.mockResolvedValue({ ok: false, reason });
    const response = await detailPOST(request("/api/highlights/detail", {
      highlightId: "456", username: "nasa", turnstileToken: "detail-token",
      paymentMethod: "pass", operationId: PASS_OPERATION_ID,
    }));
    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "PASS_OPERATION_CONFLICT", message: expect.stringContaining(message) },
    });
    expect(mocks.getDetail).not.toHaveBeenCalled();
    expect(store.commit).not.toHaveBeenCalled();
  });
});
