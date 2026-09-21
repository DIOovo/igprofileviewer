import { describe, expect, it, vi } from "vitest";
import { verifyTurnstileToken } from "./turnstile";

const options = { expectedAction: "profile_viewer" };

function verifyResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("Turnstile verification", () => {
  it("rejects a missing token without a network call", async () => {
    const fetchImpl = vi.fn();
    await expect(
      verifyTurnstileToken("", "secret", { ...options, fetchImpl }),
    ).resolves.toMatchObject({
      ok: false,
      status: 400,
      error: { code: "BOT_VERIFICATION_REQUIRED" },
    });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("rejects invalid and reused or expired tokens", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(
        verifyResponse({ success: false, "error-codes": ["timeout-or-duplicate"] }),
      );
    await expect(
      verifyTurnstileToken("token", "secret", { ...options, fetchImpl }),
    ).resolves.toMatchObject({
      ok: false,
      status: 403,
      error: { code: "BOT_VERIFICATION_REQUIRED" },
    });
  });

  it("rejects an oversized token without a network call", async () => {
    const fetchImpl = vi.fn();
    await expect(
      verifyTurnstileToken("x".repeat(2_049), "secret", {
        ...options,
        fetchImpl,
      }),
    ).resolves.toMatchObject({ ok: false, status: 403 });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("rejects a token issued for a different action", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      verifyResponse({ success: true, action: "different_action" }),
    );
    await expect(
      verifyTurnstileToken("token", "secret", { ...options, fetchImpl }),
    ).resolves.toMatchObject({ ok: false, status: 403 });
  });

  it("rejects success without the expected action", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      verifyResponse({ success: true, hostname: "example.com" }),
    );
    await expect(
      verifyTurnstileToken("test-key-token", "secret", {
        ...options,
        fetchImpl,
      }),
    ).resolves.toMatchObject({
      ok: false,
      status: 403,
      error: { code: "BOT_VERIFICATION_REQUIRED" },
    });
  });

  it("accepts a valid token and sends it only in the form body", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(verifyResponse({ success: true, action: "profile_viewer" }));
    await expect(
      verifyTurnstileToken("valid-token", "secret", {
        ...options,
        remoteIp: "203.0.113.1",
        fetchImpl,
      }),
    ).resolves.toEqual({ ok: true });

    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).not.toContain("valid-token");
    expect(String(init.body)).toContain("response=valid-token");
    expect(String(init.body)).toContain("remoteip=203.0.113.1");
  });

  it("reports missing server configuration safely", async () => {
    await expect(
      verifyTurnstileToken("token", undefined, options),
    ).resolves.toMatchObject({
      ok: false,
      status: 503,
      error: { code: "CONFIGURATION_ERROR" },
    });
  });
});
