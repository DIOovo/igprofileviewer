import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ signInWithMagicLink: vi.fn() }));
vi.mock("@/lib/auth/server", () => ({ signInWithMagicLink: mocks.signInWithMagicLink }));
import { POST } from "./route";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.signInWithMagicLink.mockResolvedValue({ ok: true });
});

describe("POST /auth/magic-link", () => {
  it("requests a passwordless Neon Auth magic link with a same-origin callback", async () => {
    const response = await POST(new Request("https://scaninsta.com/auth/magic-link", {
      method: "POST",
      body: JSON.stringify({ email: "member@example.com" }),
    }));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(mocks.signInWithMagicLink).toHaveBeenCalledWith(
      "member@example.com",
      "https://scaninsta.com/auth/complete",
      expect.any(Request),
    );
  });

  it("has no password input or password authentication path", async () => {
    await POST(new Request("https://scaninsta.com/auth/magic-link", {
      method: "POST",
      body: JSON.stringify({ email: "member@example.com", password: "ignored" }),
    }));
    expect(mocks.signInWithMagicLink).toHaveBeenCalledOnce();
    expect(mocks.signInWithMagicLink.mock.calls[0]).toHaveLength(3);
  });

  it("rejects an invalid email with INVALID_EMAIL and no-store headers", async () => {
    const response = await POST(new Request("https://scaninsta.com/auth/magic-link", {
      method: "POST",
      body: JSON.stringify({}),
    }));
    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe("INVALID_EMAIL");
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(mocks.signInWithMagicLink).not.toHaveBeenCalled();
  });

  it("maps missing auth configuration to CONFIGURATION_ERROR", async () => {
    mocks.signInWithMagicLink.mockResolvedValue({ ok: false, reason: "configuration" });
    const response = await POST(new Request("https://scaninsta.com/auth/magic-link", {
      method: "POST",
      body: JSON.stringify({ email: "member@example.com" }),
    }));
    expect(response.status).toBe(503);
    expect((await response.json()).error.code).toBe("CONFIGURATION_ERROR");
  });

  it("maps provider failures to AUTH_ERROR without leaking provider details", async () => {
    mocks.signInWithMagicLink.mockResolvedValue({ ok: false, reason: "provider" });
    const response = await POST(new Request("https://scaninsta.com/auth/magic-link", {
      method: "POST",
      body: JSON.stringify({ email: "member@example.com" }),
    }));
    expect(response.status).toBe(502);
    const payload = await response.json();
    expect(payload.error.code).toBe("AUTH_ERROR");
    expect(JSON.stringify(payload)).not.toContain("upstream");
  });
});
