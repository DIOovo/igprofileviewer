import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchTikHubProfileAbout, mapTikHubProfileAbout } from "./tikhub";

const user = {
  username: "nasa",
  full_name: "NASA",
  is_private: false,
  is_verified: true,
  edge_followed_by: { count: 100 },
  edge_follow: { count: 2 },
  edge_owner_to_timeline_media: { count: 30, edges: [] },
};

function envelope(fields = user) {
  return { code: 200, data: { status: "ok", data: { user: fields } } };
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("TikHub Profile metadata", () => {
  it("maps the documented user envelope without requiring recent posts", () => {
    expect(mapTikHubProfileAbout(envelope(), "nasa")).toMatchObject({
      ok: true,
      profile: { username: "nasa", fullName: "NASA", followers: 100, following: 2, posts: 30, isVerified: true },
    });
  });

  it("rejects mismatched accounts and incomplete fields, and distinguishes private accounts", () => {
    expect(mapTikHubProfileAbout(envelope(), "natgeo")).toBeNull();
    expect(mapTikHubProfileAbout(envelope({ ...user, edge_follow: { count: -1 } }), "nasa")).toBeNull();
    expect(mapTikHubProfileAbout(envelope({ ...user, is_private: true }), "nasa")).toMatchObject({
      ok: false,
      error: { code: "PRIVATE" },
    });
  });

  it("only calls the provider after reserving budget and clamps the UTC daily limit", async () => {
    vi.stubEnv("TIKHUB_API_KEY", "test-key");
    const fetcher = vi.fn().mockResolvedValue(Response.json(envelope()));
    const claimCall = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    vi.stubGlobal("fetch", fetcher);

    await expect(fetchTikHubProfileAbout("nasa", "lookup", claimCall)).resolves.toBeNull();
    expect(claimCall).not.toHaveBeenCalled();
    vi.stubEnv("TIKHUB_PROFILE_ABOUT_DAILY_LIMIT", "80");
    await expect(fetchTikHubProfileAbout("nasa", "lookup", claimCall)).resolves.toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
    await expect(fetchTikHubProfileAbout("nasa", "lookup", claimCall)).resolves.toMatchObject({ ok: true });
    expect(claimCall).toHaveBeenLastCalledWith(60);
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it("leaves provider errors to the fallback without retrying TikHub", async () => {
    vi.stubEnv("TIKHUB_API_KEY", "test-key");
    vi.stubEnv("TIKHUB_PROFILE_ABOUT_DAILY_LIMIT", "10");
    const fetcher = vi.fn().mockResolvedValue(Response.json({}, { status: 402 }));
    vi.stubGlobal("fetch", fetcher);

    await expect(fetchTikHubProfileAbout("nasa", "lookup", async () => true)).resolves.toBeNull();
    expect(fetcher).toHaveBeenCalledOnce();
  });
});
