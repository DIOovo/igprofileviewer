import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  createNeonAuth: vi.fn(),
}));
vi.mock("@neondatabase/auth/next/server", () => ({
  createNeonAuth: mocks.createNeonAuth,
}));

import configExport, { buildAuthMiddleware, config } from "./middleware";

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
  it("only covers /auth/complete and not public routes", () => {
    expect(config.matcher).toEqual(["/auth/complete"]);
    // A single narrow entry (not a catch-all): public routes are never routed
    // through the middleware by Next.
    expect(config.matcher).toHaveLength(1);
    expect(config.matcher[0]).not.toContain("_next");
    expect(JSON.stringify(config.matcher)).not.toContain("/pricing");
    expect(JSON.stringify(config.matcher)).not.toContain("/api/profile");
  });
});

describe("middleware behavior", () => {
  it("builds the Neon Auth middleware with a non-protective loginUrl when configured", () => {
    process.env.NEON_AUTH_BASE_URL = "https://auth.example.com";
    process.env.NEON_AUTH_COOKIE_SECRET = "x".repeat(32);
    const middleware = vi.fn();
    const middlewareFactory = vi.fn(() => middleware);
    mocks.createNeonAuth.mockReturnValue({ middleware: middlewareFactory });

    expect(buildAuthMiddleware()).toBe(middleware);
    expect(mocks.createNeonAuth).toHaveBeenCalledWith({
      baseUrl: "https://auth.example.com",
      cookies: { secret: "x".repeat(32), sessionDataTtl: 300, sameSite: "lax" },
    });
    expect(middlewareFactory).toHaveBeenCalledWith({ loginUrl: "/auth/sign-in" });
  });

  it("passes anonymous requests through when auth is not configured", async () => {
    const response = await configExport(
      new NextRequest("https://scaninsta.com/"),
    );
    expect(response.headers.get("location")).toBeNull();
    expect(mocks.createNeonAuth).not.toHaveBeenCalled();
  });
});