import { beforeEach, afterEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ store: vi.fn(), auth: vi.fn(), profile: vi.fn(), profileProvider: vi.fn(), stories: vi.fn(), list: vi.fn(), detail: vi.fn(), verify: vi.fn() }));
vi.mock("@/lib/entitlements/store", () => ({ createEntitlementStoreFromEnv: mocks.store }));
vi.mock("@/lib/entitlements/identity", () => ({ resolveAuthenticatedBillingIdentity: mocks.auth, resolveBillingIdentity: mocks.auth }));
vi.mock("@/lib/profile/cache", () => ({ createProfileCacheFromEnv: () => ({}) }));
vi.mock("@/lib/stories/cache", () => ({ createStoryCacheFromEnv: () => ({}) }));
vi.mock("@/lib/highlights/cache", () => ({ createHighlightsCacheFromEnv: () => ({}) }));
vi.mock("@/lib/profile/service", () => ({ getProfileWithCache: mocks.profile }));
vi.mock("@/lib/profile/socialcrawl", () => ({ fetchSocialCrawlProfile: mocks.profileProvider }));
vi.mock("@/lib/stories/service", () => ({ getStoriesWithCache: mocks.stories }));
vi.mock("@/lib/highlights/service", () => ({ getHighlightsListWithCache: mocks.list, getHighlightDetailWithCache: mocks.detail }));
vi.mock("@/lib/security/turnstile", () => ({ verifyTurnstileToken: mocks.verify }));
vi.mock("@/lib/experiments/chatgpt-server", () => ({ reportChatgptQuery: vi.fn(), reportChromeProfileQuery: vi.fn() }));
import { POST as profile } from "@/app/api/profile/route";
import { POST as stories } from "@/app/api/stories/route";
import { POST as list } from "@/app/api/highlights/route";
import { POST as detail } from "@/app/api/highlights/detail/route";
import { GET as offerStatus } from "@/app/api/experiments/chatgpt/route";
import { createChatgptGrant, CHATGPT_COOKIE } from "./chatgpt";
const store = { claimTurnstileToken: vi.fn(), incrementBaseRate: vi.fn(), claimChatgptFreeAttempt: vi.fn(), claimViewerFreeAttempt: vi.fn(), claimViewerFreeProviderCall: vi.fn(), getChatgptFreeRemaining: vi.fn(), releaseViewerFreeAttempt: vi.fn(), recordUsage: vi.fn(), reserve: vi.fn(), reservePass: vi.fn(), commit: vi.fn() };
let cookie: string;
beforeEach(async () => {
  vi.clearAllMocks();
  for (const k of ["PROFILE_LOOKUP_ENABLED", "STORY_LOOKUP_ENABLED", "CHATGPT_FREE_EXPERIMENT_ENABLED"]) vi.stubEnv(k, "true");
  for (const k of ["SOCIALCRAWL_API_KEY", "NEXT_PUBLIC_TURNSTILE_SITE_KEY", "TURNSTILE_SECRET_KEY", "CHATGPT_OFFER_SECRET"]) vi.stubEnv(k, "test-key-at-least-32-characters-long");
  cookie = `${CHATGPT_COOKIE}=${await createChatgptGrant()}`;
  mocks.store.mockReturnValue(store); mocks.auth.mockResolvedValue(null); mocks.verify.mockResolvedValue({ ok: true });
  store.releaseViewerFreeAttempt.mockResolvedValue(undefined);
  store.claimTurnstileToken.mockResolvedValue(true); store.incrementBaseRate.mockResolvedValue(1); store.claimViewerFreeProviderCall.mockResolvedValue(true);
  store.claimChatgptFreeAttempt.mockResolvedValue({ ok: true, reservation: { accountKey: "a", ipKey: "b", requestId: "r", tool: "profile", campaignReservationKey: "promo" } });
  const response = { ok: true, profile: { username: "nasa" }, status: "NO_ACTIVE_STORIES", stories: [], highlights: [], items: [] };
  for (const mock of [mocks.profile, mocks.stories, mocks.list, mocks.detail]) mock.mockResolvedValue({ response, cacheHit: true, providerCreditsUsed: 0 });
});
afterEach(() => vi.unstubAllEnvs());
function req(path: string, extra: object = {}, signed = true, headers: Record<string, string> = {}) {
  return new Request(`https://scaninsta.com${path}`, { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.8", ...(signed ? { cookie } : {}), ...headers }, body: JSON.stringify({ input: "nasa", username: "nasa", highlightId: "123", turnstileToken: "fresh-token", billingMode: "free", ...extra }) });
}
it.each([["profile", profile, "/api/profile"], ["story", stories, "/api/stories"], ["highlights", list, "/api/highlights"], ["detail", detail, "/api/highlights/detail"]] as const)("%s honors signed anonymous enrollment without paid reservations or an invented account", async (_, route, path) => {
  const r = await route(req(path)); expect(r.status).toBe(200);
  expect(store.claimChatgptFreeAttempt).toHaveBeenCalledOnce(); expect(mocks.auth).not.toHaveBeenCalled();
  expect(store.reserve).not.toHaveBeenCalled(); expect(store.reservePass).not.toHaveBeenCalled(); expect(store.commit).not.toHaveBeenCalled();
  expect(store.recordUsage).toHaveBeenCalledWith(expect.objectContaining({ accountId: null, anonymousIdentityHash: expect.any(String), credits: 0 }));
});
it("the same enrollment and IP use the same quota across all tools; fourth query is refused", async () => {
  let n = 0;
  store.claimChatgptFreeAttempt.mockImplementation(async () => ++n <= 3 ? { ok: true, reservation: { accountKey: "a", ipKey: "b", requestId: "r", tool: "profile" } } : { ok: false, reason: "account_limit" });
  expect((await profile(req('/api/profile'))).status).toBe(200); expect((await stories(req('/api/stories'))).status).toBe(200); expect((await list(req('/api/highlights'))).status).toBe(200);
  const r = await detail(req('/api/highlights/detail')); expect(r.status).toBe(429); expect(mocks.detail).not.toHaveBeenCalled();
  const keys = store.claimChatgptFreeAttempt.mock.calls.map(x => x.slice(0, 2)); expect(keys.every(x => JSON.stringify(x) === JSON.stringify(keys[0]))).toBe(true);
});
it("ordinary anonymous visitors retain the login requirement and cannot buy free detail via a body flag", async () => {
  expect((await profile(req('/api/profile', {}, false))).status).toBe(401); expect((await detail(req('/api/highlights/detail', {}, false))).status).toBe(401); expect(store.claimChatgptFreeAttempt).not.toHaveBeenCalled(); expect(store.reserve).not.toHaveBeenCalled();
});
it("invalid human verification cannot consume quota or call upstream", async () => {
  mocks.verify.mockResolvedValue({ ok: false, status: 403, error: { code: "BOT_VERIFICATION_REQUIRED", message: "verify" } });
  expect((await profile(req('/api/profile'))).status).toBe(403); expect(store.claimChatgptFreeAttempt).not.toHaveBeenCalled(); expect(mocks.profile).not.toHaveBeenCalled();
});
it("global provider budget remains mandatory on the highlights detail fetch", async () => {
  store.claimViewerFreeProviderCall.mockResolvedValue(false);
  mocks.detail.mockImplementation(async (_id, options) => { const fetched = await options.fetchDetail(); return { ...fetched, cacheHit: false }; });
  const r = await detail(req('/api/highlights/detail')); expect(r.status).toBe(503); expect(store.releaseViewerFreeAttempt).toHaveBeenCalled();
});

it("eligibility does not wait for Redis and does not expose the signed enrollment ID", async () => {
  store.getChatgptFreeRemaining.mockRejectedValue(new Error("Redis cold"));
  const r = await offerStatus(new Request("https://scaninsta.com/api/experiments/chatgpt?eligibility=1", { headers: { cookie } }));
  expect(r.status).toBe(200); expect(await r.json()).toMatchObject({ eligible: true, remaining: null, source: "chatgpt" });
  expect(store.getChatgptFreeRemaining).not.toHaveBeenCalled();
});

const chromeHeaders = {
  "user-agent": "Mozilla/5.0 Chrome/142.0.0.0 Safari/537.36",
  "x-vercel-forwarded-for": "203.0.113.8",
  "x-vercel-ip-country": "US",
};

it.each(["US", "DE", "BR"])("offers Chrome one free Profile lookup through the shared hashed network counter in %s", async (country) => {
  const headers = { ...chromeHeaders, "x-vercel-ip-country": country };
  store.getChatgptFreeRemaining.mockResolvedValue(1);
  const url = "https://scaninsta.com/api/experiments/chatgpt?eligibility=1";
  const legacy = await offerStatus(new Request(url, { headers }));
  expect(await legacy.json()).toEqual({ eligible: false });
  const offer = await offerStatus(new Request(url + "&tool=profile", { headers }));
  expect(await offer.json()).toEqual({ eligible: true, source: "chrome", remaining: 1, limit: 1 });
  const [visitor, network] = store.getChatgptFreeRemaining.mock.calls[0];
  expect(network).toMatch(/^[a-f0-9]{64}$/);
  expect(visitor).toBe(`chrome:${network}`);
  expect((await profile(req("/api/profile", {}, false, headers))).status).toBe(200);
  expect(store.claimChatgptFreeAttempt).toHaveBeenCalledWith(visitor, network, expect.any(String), 1);
  expect(store.claimViewerFreeProviderCall).not.toHaveBeenCalled();
  expect(store.reserve).not.toHaveBeenCalled();
  expect((await stories(req("/api/stories", {}, false, headers))).status).toBe(401);
  expect((await list(req("/api/highlights", {}, false, headers))).status).toBe(401);
  expect(store.claimChatgptFreeAttempt).toHaveBeenCalledOnce();
});

it("uses the verified legacy offer in Chrome when the visitor already has it", async () => {
  const r = await profile(req("/api/profile", {}, true, { ...chromeHeaders, "x-vercel-ip-country": "GB" }));
  expect(r.status).toBe(200);
  expect(store.claimChatgptFreeAttempt).toHaveBeenCalledWith(expect.any(String), expect.any(String), expect.any(String));
  expect(mocks.auth).not.toHaveBeenCalled();
});

it("honors the original Safari trial outside Chrome's allowed countries", async () => {
  const grant = await createChatgptGrant(Date.now(), "safari");
  const headers = {
    cookie: `${CHATGPT_COOKIE}=${grant}`,
    "x-vercel-ip-country": "GB",
    "user-agent": "Mozilla/5.0 Version/18.0 Safari/605.1.15",
  };
  const url = "https://scaninsta.com/api/experiments/chatgpt?eligibility=1";
  const allowed = await offerStatus(new Request(url, { headers }));
  expect(await allowed.json()).toMatchObject({ eligible: true, source: "safari", limit: 3 });
  expect((await stories(req("/api/stories", {}, false, headers))).status).toBe(200);
  expect(store.claimChatgptFreeAttempt).toHaveBeenCalledOnce();
});

it("keeps the account allowance for a signed-in Chrome visitor", async () => {
  mocks.auth.mockResolvedValue({ accountId: "account", plan: "free" });
  store.claimViewerFreeAttempt.mockResolvedValue({ ok: true, reservation: { accountKey: "a", ipKey: "b", requestId: "r" } });
  expect((await profile(req("/api/profile", {}, false, chromeHeaders))).status).toBe(200);
  expect(store.claimViewerFreeAttempt).toHaveBeenCalledWith("account", expect.any(String), "profile", expect.any(String));
  expect(store.claimChatgptFreeAttempt).not.toHaveBeenCalled();
});

it.each(["GB", "AR", "XX", ""])("does not offer the new Chrome allowance for country %s", async (country) => {
  const headers = { ...chromeHeaders, "x-vercel-ip-country": country };
  const offer = await offerStatus(new Request("https://scaninsta.com/api/experiments/chatgpt?eligibility=1&tool=profile", { headers }));
  expect(await offer.json()).toEqual({ eligible: false });
  expect((await profile(req("/api/profile", {}, false, headers))).status).toBe(401);
  expect(store.getChatgptFreeRemaining).not.toHaveBeenCalled();
  expect(store.claimChatgptFreeAttempt).not.toHaveBeenCalled();
  expect(mocks.profile).not.toHaveBeenCalled();
});

it.each([
  { "user-agent": chromeHeaders["user-agent"], "x-vercel-ip-country": "US" },
  { ...chromeHeaders, "x-vercel-forwarded-for": "invalid" },
  { ...chromeHeaders, "user-agent": chromeHeaders["user-agent"] + " Edg/142.0" },
])("requires a Chrome browser and a valid IP from the platform", async (headers) => {
  expect((await profile(req("/api/profile", {}, false, headers))).status).toBe(401);
  expect(store.claimChatgptFreeAttempt).not.toHaveBeenCalled();
});

it("releases the Chrome allowance when the lookup fails", async () => {
  mocks.profile.mockResolvedValue({ response: { ok: false, error: { code: "PRIVATE", message: "Private" } }, cacheHit: false, providerCreditsUsed: 1 });
  const r = await profile(req("/api/profile", {}, false, chromeHeaders));
  expect((await r.json()).error.code).toBe("PRIVATE");
  expect(store.releaseViewerFreeAttempt).toHaveBeenCalledOnce();
});

it("checks both the shared and Chrome budget before attempting an uncached lookup", async () => {
  store.claimViewerFreeProviderCall.mockResolvedValue(false);
  mocks.profile.mockImplementation(async (username, options) => ({
    ...await options.fetchProfile(username, "generation"),
    cacheHit: false,
  }));
  mocks.profileProvider.mockImplementation(async (_handle, _generation, _options, _cachedAbout, claim) => {
    if (await claim()) throw new Error("Budget unexpectedly allowed the upstream call");
    return { response: { ok: false, error: { code: "FREE_VIEWER_BUDGET_REACHED", message: "Limit" } }, providerCreditsUsed: 0 };
  });
  const r = await profile(req("/api/profile", {}, false, chromeHeaders));
  expect((await r.json()).error.code).toBe("FREE_VIEWER_BUDGET_REACHED");
  expect(store.claimViewerFreeProviderCall).toHaveBeenCalledExactlyOnceWith(100, 20);
  expect(store.releaseViewerFreeAttempt).toHaveBeenCalledOnce();
});
