import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchProfile } from "./client";

afterEach(() => vi.unstubAllGlobals());

describe("profile client", () => {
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
