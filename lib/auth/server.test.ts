import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  post: vi.fn(),
  createNeonAuth: vi.fn(),
}));

vi.mock("@neondatabase/auth/next/server", () => ({
  createNeonAuth: mocks.createNeonAuth,
}));

describe("signInWithMagicLink", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    process.env.NEON_AUTH_BASE_URL = "https://auth.example.com";
    process.env.NEON_AUTH_COOKIE_SECRET = "x".repeat(32);
    mocks.createNeonAuth.mockReturnValue({
      handler: () => ({ POST: mocks.post }),
    });
    mocks.post.mockResolvedValue(new Response('{"status":true}', { status: 200 }));
  });

  it("routes through the verified Neon Auth proxy handler path", async () => {
    const { signInWithMagicLink } = await import("./server");
    const request = new Request("http://localhost:3000/auth/magic-link", { method: "POST" });
    const result = await signInWithMagicLink("member@example.com", "http://localhost:3000/", request);
    expect(result).toEqual({ ok: true });
    const [proxyRequest, context] = mocks.post.mock.calls[0];
    expect(new URL(proxyRequest.url).pathname).toBe("/api/auth/sign-in/magic-link");
    expect(await context.params).toEqual({ path: ["sign-in", "magic-link"] });
    expect(await proxyRequest.json()).toEqual({
      email: "member@example.com",
      callbackURL: "http://localhost:3000/",
    });
  });

  it("maps a provider failure to a generic auth error", async () => {
    mocks.post.mockResolvedValue(new Response('{"message":"upstream detail"}', { status: 500 }));
    const { signInWithMagicLink } = await import("./server");
    const result = await signInWithMagicLink(
      "member@example.com",
      "http://localhost:3000/",
      new Request("http://localhost:3000/auth/magic-link", { method: "POST" }),
    );
    expect(result).toEqual({ ok: false, reason: "provider" });
  });

  it("reports missing configuration without calling the provider", async () => {
    delete process.env.NEON_AUTH_BASE_URL;
    const { signInWithMagicLink } = await import("./server");
    const result = await signInWithMagicLink(
      "member@example.com",
      "http://localhost:3000/",
      new Request("http://localhost:3000/auth/magic-link", { method: "POST" }),
    );
    expect(result).toEqual({ ok: false, reason: "configuration" });
    expect(mocks.post).not.toHaveBeenCalled();
  });
});
