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

import configExport, { config } from "./middleware";

const PREV_ENV = { ...process.env };

beforeEach(() => {
  vi.clearAllMocks();
  delete process.env.NEON_AUTH_BASE_URL;
  delete process.env.NEON_AUTH_COOKIE_SECRET;
});

afterEach(() => {
  process.env = { ...PREV_ENV };
});

describe("middleware matcher", () => {
  it("covers /auth/complete and locale-routed pages", () => {
    expect(config.matcher).toHaveLength(2);
    expect(config.matcher[0]).toBe("/auth/complete");
    expect(config.matcher[1]).toContain("_next");
    expect(config.matcher[1]).toContain(".*\\..*");
  });
});

describe("middleware behavior", () => {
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
});
