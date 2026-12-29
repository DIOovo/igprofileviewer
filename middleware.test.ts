import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  createNeonAuth: vi.fn(),
  createIntlMiddleware: vi.fn(),
}));

vi.mock("@neondatabase/auth/next/server", () => ({
  createNeonAuth: mocks.createNeonAuth,
}));

vi.mock("next-intl/middleware", () => ({
  default: mocks.createIntlMiddleware,
}));

const mockIntlMiddleware = vi.fn(() => new Response(null));
mocks.createIntlMiddleware.mockReturnValue(mockIntlMiddleware);

import { createChatgptGrant } from "@/lib/experiments/chatgpt";
import configExport, { config } from "./middleware";

const PREV_ENV = { ...process.env };

beforeEach(() => {
  vi.clearAllMocks();
  delete process.env.NEON_AUTH_BASE_URL;
  delete process.env.NEON_AUTH_COOKIE_SECRET;
  delete process.env.CHATGPT_FREE_EXPERIMENT_ENABLED;
});

afterEach(() => {
  process.env = { ...PREV_ENV };
});

describe("middleware matcher", () => {
  it("covers /auth/complete and locale-routed pages", () => {
    expect(config.matcher).toHaveLength(3);
    expect(config.matcher).toContain("/api/site-bridge");
    expect(config.matcher).toContain("/auth/complete");
    expect(config.matcher[2]).toContain("_next");
    expect(config.matcher[2]).toContain(".*\\..*");
  });
});

describe("middleware behavior", () => {
  it("skips site middleware for bridge POST and gates other methods", async () => {
    const url = "https://scaninsta.com/api/site-bridge?internal=1";
    process.env.SITE_BRIDGE_SECRET = "";
    expect((await configExport(new NextRequest(url, { method: "GET" }))).status).toBe(404);
    process.env.SITE_BRIDGE_SECRET = "k".repeat(64);
    for (const method of ["GET", "HEAD", "PUT", "PATCH", "DELETE", "OPTIONS"]) {
      const result = await configExport(new NextRequest(url, { method }));
      expect(result.status).toBe(405);
      expect(result.headers.get("allow")).toBe("POST");
      expect(result.headers.get("cache-control")).toBe("no-store");
    }
    const post = await configExport(new NextRequest(url, { method: "POST" }));
    expect(post.headers.get("x-middleware-next")).toBe("1");
    expect(mocks.createIntlMiddleware).not.toHaveBeenCalled();
    expect(mocks.createNeonAuth).not.toHaveBeenCalled();
  });

  it("routes auth requests through Neon Auth middleware when configured", async () => {
    process.env.NEON_AUTH_BASE_URL = "https://auth.example.com";
    process.env.NEON_AUTH_COOKIE_SECRET = "x".repeat(32);
    const authMiddleware = vi.fn(() => new Response(null, { status: 307 }));
    const middlewareFactory = vi.fn(() => authMiddleware);
    mocks.createNeonAuth.mockReturnValue({ middleware: middlewareFactory });

    const response = await configExport(
      new NextRequest("https://scaninsta.com/auth/complete"),
    );
    expect(response.status).toBe(307);
  });

  it("keeps locale-prefixed auth callbacks on the Neon Auth middleware", async () => {
    process.env.NEON_AUTH_BASE_URL = "https://auth.example.com";
    process.env.NEON_AUTH_COOKIE_SECRET = "x".repeat(32);
    const authMiddleware = vi.fn(() => new Response(null, { status: 307 }));
    mocks.createNeonAuth.mockReturnValue({ middleware: () => authMiddleware });

    const response = await configExport(
      new NextRequest("https://scaninsta.com/de/auth/complete"),
    );
    expect(response.status).toBe(307);
    expect(authMiddleware).toHaveBeenCalledOnce();
    expect(mockIntlMiddleware).not.toHaveBeenCalled();
  });

  it("routes public requests through intl middleware", async () => {
    const response = await configExport(
      new NextRequest("https://scaninsta.com/"),
    );
    expect(mockIntlMiddleware).toHaveBeenCalled();
    expect(mocks.createNeonAuth).not.toHaveBeenCalled();
  });

  it("sets or clears an analytics-only cookie and preserves other query parameters", async () => {
    const response = await configExport(new NextRequest("https://scaninsta.com/de/pricing?internal=1&utm_source=check"));
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("https://scaninsta.com/de/pricing?utm_source=check");
    expect(response.headers.get("set-cookie")).toContain("scaninsta_internal_analytics=1");
    expect(response.headers.get("set-cookie")).toContain("HttpOnly");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    const reset = await configExport(new NextRequest("https://scaninsta.com/?internal=0"));
    expect(reset.headers.get("set-cookie")).toContain("Max-Age=0");
  });
});


it("enrolls GPT source landings with a signed HttpOnly cookie while keeping the landing private", async () => {
  process.env.CHATGPT_FREE_EXPERIMENT_ENABLED = "true";
  process.env.CHATGPT_OFFER_SECRET = "test-offer-secret-at-least-32-characters";
  const response = await configExport(new NextRequest("https://scaninsta.com/?utm_source=chatgpt.com"));
  expect(response.headers.get("set-cookie")).toContain("scaninsta_gpt_offer=v2.");
  expect(response.headers.get("set-cookie")).toContain("HttpOnly");
  expect(response.headers.get("set-cookie")).toContain("Secure");
  expect(response.headers.get("cache-control")).toBe("private, no-store");
});

it("enrolls a Safari landing and keeps an existing offer rather than issuing a second allowance", async () => {
  process.env.CHATGPT_FREE_EXPERIMENT_ENABLED = "true";
  process.env.CHATGPT_OFFER_SECRET = "test-offer-secret-at-least-32-characters";
  mockIntlMiddleware.mockImplementation(() => new Response(null));
  const ua = "Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1";
  const first = await configExport(new NextRequest("https://scaninsta.com/", { headers: { "user-agent": ua } }));
  expect(first.headers.get("set-cookie")).toContain(".safari.");
  const grant = (await createChatgptGrant())!;
  const existing = await configExport(new NextRequest("https://scaninsta.com/?utm_source=chatgpt.com", { headers: { "user-agent": ua, cookie: `scaninsta_gpt_offer=${grant}` } }));
  expect(existing.headers.get("set-cookie")).toBeNull();
});
