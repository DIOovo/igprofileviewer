import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ProfileResponse } from "@/lib/types";

const mocks = vi.hoisted(() => ({
  createCache: vi.fn(),
  lookup: vi.fn(),
  verify: vi.fn(),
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
  vi.stubEnv("ENABLE_MOCK", "0");
  vi.stubEnv("SOCIALCRAWL_API_KEY", "provider-key");
  vi.stubEnv("TURNSTILE_SECRET_KEY", "turnstile-secret");
  mocks.createCache.mockReturnValue(cache);
  cache.increment.mockResolvedValue(1);
  mocks.verify.mockResolvedValue({ ok: true });
  mocks.lookup.mockResolvedValue(profile);
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

describe("POST /api/profile", () => {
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
    ["missing", "", 400],
    ["invalid", "bad", 403],
    ["wrong-action", "wrong", 403],
  ])("blocks %s Turnstile verification before provider work", async (_case, token, status) => {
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

  it("allows a verified request to reach the cached profile service", async () => {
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

  it("applies the cheap rate limit before Turnstile", async () => {
    cache.increment.mockResolvedValue(61);
    const response = await POST(request({ input: "nasa", turnstileToken: "valid" }));
    expect(response.status).toBe(429);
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
