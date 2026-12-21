import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchProfile, fetchProfilePreview } from "./client";

afterEach(() => vi.unstubAllGlobals());

describe("profile client", () => {
  it("sends a cache-only request for a guest preview", async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => Response.json(
      { ok: false, error: { code: "AUTH_REQUIRED", message: "Sign in" } },
      { status: 401 },
    ));
    vi.stubGlobal("fetch", fetchMock);

    await fetchProfilePreview("example_user", "fresh-token");

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith("/api/profile", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({
        input: "example_user",
        turnstileToken: "fresh-token",
        billingMode: "free",
        cacheOnly: true,
      }),
    }));
  });

  it("sends the lookup in a POST body without putting the username in the URL", async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => Response.json(
      { ok: false, error: { code: "NOT_FOUND", message: "Not found" } },
      { status: 404, headers: { "X-Lookup-Feedback-Id": "lookup-receipt" } },
    ));
    vi.stubGlobal("fetch", fetchMock);

    expect(await fetchProfile("example_user", "fresh-token")).toMatchObject({
      ok: false, feedbackRequestId: "lookup-receipt",
    });

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/profile",
      expect.objectContaining({ method: "POST" }),
    );
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toMatchObject({
      input: "example_user",
      turnstileToken: "fresh-token",
    });
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).not.toHaveProperty(
      "turnstileUnavailable",
    );
  });
});
