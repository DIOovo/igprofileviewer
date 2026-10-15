import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ signOut: vi.fn() }));
vi.mock("@/lib/auth/server", () => ({ signOut: mocks.signOut }));
import { POST } from "./route";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.signOut.mockResolvedValue({ ok: true });
});

describe("POST /auth/logout", () => {
  it("invalidates the Neon Auth session and redirects home", async () => {
    const response = await POST(new Request("https://scaninsta.com/auth/logout", { method: "POST" }));
    expect(mocks.signOut).toHaveBeenCalledOnce();
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("https://scaninsta.com/");
  });

  it("preserves a supported locale after sign-out", async () => {
    const response = await POST(new Request(
      "https://scaninsta.com/de/auth/logout",
      { method: "POST" },
    ));
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("https://scaninsta.com/de");
  });
});
