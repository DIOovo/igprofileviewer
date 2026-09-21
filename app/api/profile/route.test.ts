import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ProfileResponse } from "@/lib/types";

const mocks = vi.hoisted(() => ({
  createCache: vi.fn(),
  lookup: vi.fn(),
  verify: vi.fn(),
  socialCrawl: vi.fn(),
}));

vi.mock("@/lib/profile/cache", () => ({
  createProfileCacheFromEnv: mocks.createCache,
}));
vi.mock("@/lib/profile/service", () => ({
  getProfileWithCache: mocks.lookup,
}));
vi.mock("@/lib/security/turnstile", () => ({
  verifyTurnstileToken: mocks.verify,
}));
vi.mock("@/lib/profile/socialcrawl", () => ({
  fetchSocialCrawlProfile: mocks.socialCrawl,
}));

import { POST } from "./route";

const profile: ProfileResponse = {
  ok: true,
  profile: {
    username: "nasa",
    fullName: null,
    bio: null,
    avatarUrl: null,
    followers: null,
    following: null,
    posts: null,
    isVerified: null,
    recentPosts: [],
    recentPostsStatus: "empty",
    fetchedAt: "2026-09-21T00:00:00.000Z",
  },
};

const cache = {
  increment: vi.fn().mockResolvedValue(1),
  acquireLock: vi.fn().mockResolvedValue(true),
};

function request(body: unknown) {
  return new Request("https://scaninsta.com/api/profile", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": "203.0.113.5",
    },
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
  cache.increment.mockResolvedValue(1);
  cache.acquireLock.mockResolvedValue(true);
  mocks.verify.mockResolvedValue({ ok: true });
  mocks.lookup.mockResolvedValue(profile);
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

describe("POST /api/profile", () => {
  it.each([undefined, "false", "0", "TRUE", ""])(
    "blocks lookup when PROFILE_LOOKUP_ENABLED is %s before any work",
    async (value) => {
      vi.stubEnv("PROFILE_LOOKUP_ENABLED", value);
      const malformed = new Request("https://scaninsta.com/api/profile", {
        method: "POST",
        body: "{",
      });
      const response = await POST(malformed);
      expect(response.status).toBe(503);
      await expect(response.json()).resolves.toEqual({
        ok: false,
        error: {
          code: "PROFILE_LOOKUP_DISABLED",
          message: "Profile lookup is temporarily unavailable.",
        },
      });
      expect(mocks.createCache).not.toHaveBeenCalled();
      expect(cache.increment).not.toHaveBeenCalled();
      expect(cache.acquireLock).not.toHaveBeenCalled();
      expect(mocks.verify).not.toHaveBeenCalled();
      expect(mocks.lookup).not.toHaveBeenCalled();
      expect(mocks.socialCrawl).not.toHaveBeenCalled();
    },
  );

  it("rejects repeated direct lookups with different users and forged verification flags", async () => {
    vi.stubEnv("PROFILE_LOOKUP_ENABLED", "false");
    const responses = await Promise.all(
      ["nasa", "kjdriven", "other_public_user"].map((input) =>
        POST(request({ input, turnstileToken: "forged", turnstileUnavailable: true })),
      ),
    );
    expect(responses.map(({ status }) => status)).toEqual([503, 503, 503]);
    expect(mocks.createCache).not.toHaveBeenCalled();
    expect(mocks.verify).not.toHaveBeenCalled();
    expect(mocks.lookup).not.toHaveBeenCalled();
    expect(mocks.socialCrawl).not.toHaveBeenCalled();
  });

  it("rejects malformed JSON before verification or provider work", async () => {
    const malformed = new Request("https://scaninsta.com/api/profile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{",
    });
    const response = await POST(malformed);
    expect(response.status).toBe(400);
    expect(mocks.verify).not.toHaveBeenCalled();
    expect(mocks.lookup).not.toHaveBeenCalled();
    expect(cache.acquireLock).not.toHaveBeenCalled();
  });

  it("rejects oversized request bodies before parsing", async () => {
    const oversized = new Request("https://scaninsta.com/api/profile", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Content-Length": "4097",
      },
      body: JSON.stringify({ input: "nasa", turnstileToken: "valid" }),
    });
    const response = await POST(oversized);
    expect(response.status).toBe(400);
    expect(mocks.verify).not.toHaveBeenCalled();
    expect(mocks.lookup).not.toHaveBeenCalled();
  });

  it("rejects an invalid username before verification or provider work", async () => {
    const response = await POST(request({ input: "not valid!", turnstileToken: "x" }));
    expect(response.status).toBe(400);
    expect(cache.acquireLock).not.toHaveBeenCalled();
    expect(mocks.verify).not.toHaveBeenCalled();
    expect(mocks.lookup).not.toHaveBeenCalled();
  });

  it("rejects a non-string input field", async () => {
    const response = await POST(request({ input: { username: "nasa" }, turnstileToken: "x" }));
    expect(response.status).toBe(400);
    expect(mocks.verify).not.toHaveBeenCalled();
    expect(mocks.lookup).not.toHaveBeenCalled();
  });

  it.each([
    ["invalid", "bad", 403],
    ["wrong-action", "wrong", 403],
  ])("blocks %s Turnstile verification before provider work", async (_case, token, status) => {
    cache.acquireLock.mockResolvedValue(false);
    mocks.verify.mockResolvedValue({
      ok: false,
      status,
      error: {
        code: "BOT_VERIFICATION_REQUIRED",
        message: "Please complete the verification and try again.",
      },
    });
    const response = await POST(request({ input: "nasa", turnstileToken: token }));
    expect(response.status).toBe(status);
    expect(mocks.lookup).not.toHaveBeenCalled();
  });

  it("allows the first valid request without a Turnstile token", async () => {
    const response = await POST(request({ input: "nasa" }));
    expect(response.status).toBe(200);
    expect(mocks.verify).not.toHaveBeenCalled();
    expect(mocks.lookup).toHaveBeenCalledTimes(1);
    expect(cache.acquireLock).toHaveBeenCalledWith(
      expect.stringMatching(/^profile-first:[a-f0-9]{64}$/),
      "claimed",
      86_400_000,
    );
    expect(cache.acquireLock.mock.calls[0][0]).not.toContain("203.0.113.5");
  });

  it("requires Turnstile from the second request onward", async () => {
    cache.acquireLock.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    expect((await POST(request({ input: "nasa" }))).status).toBe(200);
    const response = await POST(request({ input: "nasa" }));
    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "BOT_VERIFICATION_REQUIRED" },
    });
    expect(mocks.verify).not.toHaveBeenCalled();
    expect(mocks.lookup).toHaveBeenCalledTimes(1);
  });

  it("permits only one of two concurrent requests to claim the first pass", async () => {
    cache.acquireLock.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    const responses = await Promise.all([
      POST(request({ input: "nasa" })),
      POST(request({ input: "nasa" })),
    ]);
    expect(responses.map((response) => response.status).sort()).toEqual([200, 403]);
    expect(mocks.lookup).toHaveBeenCalledTimes(1);
  });

  it("bounds the unavailable-widget fallback to two requests per IP in 24 hours", async () => {
    cache.acquireLock.mockResolvedValue(false);
    let fallbackCount = 0;
    cache.increment.mockImplementation(async (key: string) =>
      key.startsWith("profile-turnstile-fallback:") ? ++fallbackCount : 1,
    );
    const statuses = [];
    for (let index = 0; index < 3; index++) {
      statuses.push((await POST(request({ input: "nasa", turnstileUnavailable: true }))).status);
    }
    expect(statuses).toEqual([200, 200, 429]);
    expect(mocks.lookup).toHaveBeenCalledTimes(2);
    const fallbackCalls = cache.increment.mock.calls.filter(([key]) =>
      key.startsWith("profile-turnstile-fallback:"),
    );
    expect(fallbackCalls).toHaveLength(3);
    expect(fallbackCalls[0][1]).toBe(86_400);
    expect(fallbackCalls[0][0]).not.toContain("203.0.113.5");
  });

  it("does not accept a missing token without the unavailable signal", async () => {
    cache.acquireLock.mockResolvedValue(false);
    const response = await POST(request({ input: "nasa", turnstileToken: "" }));
    expect(response.status).toBe(403);
    expect(mocks.lookup).not.toHaveBeenCalled();
  });

  it.each([
    ["invalid", "bad", 403],
    ["wrong-action", "wrong", 403],
  ])("rejects %s even when unavailable is claimed", async (_case, token, status) => {
    cache.acquireLock.mockResolvedValue(false);
    mocks.verify.mockResolvedValue({
      ok: false,
      status,
      error: { code: "BOT_VERIFICATION_REQUIRED", message: "Please complete the verification and try again." },
    });
    const response = await POST(request({ input: "nasa", turnstileToken: token, turnstileUnavailable: true }));
    expect(response.status).toBe(status);
    expect(mocks.lookup).not.toHaveBeenCalled();
  });

  it("fails closed when Redis configuration is unavailable", async () => {
    mocks.createCache.mockReturnValue(null);
    const response = await POST(request({ input: "nasa", turnstileToken: "valid" }));
    expect(response.status).toBe(503);
    expect(mocks.verify).not.toHaveBeenCalled();
    expect(mocks.lookup).not.toHaveBeenCalled();
  });

  it("allows a verified request to reach the cached profile service", async () => {
    cache.acquireLock.mockResolvedValue(false);
    const response = await POST(
      request({ input: "https://instagram.com/nasa/", turnstileToken: "valid" }),
    );
    expect(response.status).toBe(200);
    expect(mocks.verify).toHaveBeenCalledWith(
      "valid",
      "turnstile-secret",
      expect.objectContaining({
        expectedAction: "profile_viewer",
        remoteIp: "203.0.113.5",
      }),
    );
    expect(mocks.lookup).toHaveBeenCalledWith(
      "nasa",
      expect.objectContaining({ cache }),
    );
    expect(response.headers.get("cache-control")).toContain("no-store");
  });

  it("returns a safe configuration error without provider work", async () => {
    vi.stubEnv("SOCIALCRAWL_API_KEY", "");
    const response = await POST(request({ input: "nasa", turnstileToken: "valid" }));
    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({
      ok: false,
      error: { code: "CONFIGURATION_ERROR" },
    });
    expect(mocks.verify).not.toHaveBeenCalled();
    expect(mocks.lookup).not.toHaveBeenCalled();
  });

  it.each([
    "SOCIALCRAWL_API_KEY",
    "NEXT_PUBLIC_TURNSTILE_SITE_KEY",
    "TURNSTILE_SECRET_KEY",
  ])("fails closed when %s is missing", async (variable) => {
    vi.stubEnv(variable, "");
    const response = await POST(request({ input: "nasa", turnstileToken: "valid" }));
    expect(response.status).toBe(503);
    expect(mocks.lookup).not.toHaveBeenCalled();
  });

  it("never enables mock in production even with ENABLE_MOCK=1", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ENABLE_MOCK", "1");
    vi.stubEnv("SOCIALCRAWL_API_KEY", "");
    const response = await POST(request({ input: "public.demo", turnstileToken: "valid" }));
    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({
      ok: false,
      error: { code: "CONFIGURATION_ERROR" },
    });
  });

  it("applies the cheap rate limit before Turnstile", async () => {
    cache.increment.mockResolvedValue(61);
    const response = await POST(request({ input: "nasa", turnstileToken: "valid" }));
    expect(response.status).toBe(429);
    expect(cache.acquireLock).not.toHaveBeenCalled();
    expect(mocks.verify).not.toHaveBeenCalled();
    expect(mocks.lookup).not.toHaveBeenCalled();
  });

  it.each([
    ["NOT_FOUND", 404],
    ["PRIVATE", 403],
    ["RATE_LIMITED", 429],
    ["UPSTREAM_TIMEOUT", 504],
    ["UPSTREAM_UNAVAILABLE", 503],
    ["INSUFFICIENT_CREDITS", 503],
    ["NETWORK_ERROR", 502],
    ["INTERNAL", 500],
  ] as const)("maps %s to HTTP %i", async (code, status) => {
    mocks.lookup.mockResolvedValue({
      ok: false,
      error: { code, message: "Profile lookup failed." },
    });
    const response = await POST(
      request({ input: "nasa", turnstileToken: "valid" }),
    );
    expect(response.status).toBe(status);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      error: { code, message: "Profile lookup failed." },
    });
    expect(mocks.lookup).toHaveBeenCalledTimes(1);
  });
});
