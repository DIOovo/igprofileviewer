import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getNeonAuthConfig } from "./config";

const PREV_ENV = { ...process.env };

beforeEach(() => {
  delete process.env.NEON_AUTH_BASE_URL;
  delete process.env.NEON_AUTH_COOKIE_SECRET;
});

afterEach(() => {
  process.env = { ...PREV_ENV };
});

describe("getNeonAuthConfig", () => {
  it("returns null when env is missing", () => {
    expect(getNeonAuthConfig()).toBeNull();
  });

  it("returns a single shared config with identical cookie settings", () => {
    process.env.NEON_AUTH_BASE_URL = "https://auth.example.com";
    process.env.NEON_AUTH_COOKIE_SECRET = "s".repeat(32);
    const config = getNeonAuthConfig();
    expect(config).toMatchObject({
      baseUrl: "https://auth.example.com",
      cookies: { secret: "s".repeat(32), sessionDataTtl: 300, sameSite: "lax" },
    });
    // sameSite must never be "strict" — Magic Link lands from an external domain.
    expect(config?.cookies.sameSite).not.toBe("strict");
  });
});
