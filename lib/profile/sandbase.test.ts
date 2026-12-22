import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchSandbaseProfile } from "./sandbase";

const claimCall = vi.fn();
const fetchApi = vi.fn();

const profile = {
  username: "nasa",
  full_name: "NASA",
  is_private: false,
  edge_followed_by: { count: 100 },
  edge_follow: { count: 2 },
  edge_owner_to_timeline_media: {
    count: 30,
    edges: ["one", "two", "three", "different-owner"].map((id) => ({
      node: {
        id,
        shortcode: id,
        display_url: `https://cdninstagram.example/${id}.jpg`,
        owner: { username: id === "different-owner" ? "another" : "nasa" },
      },
    })),
  },
};

beforeEach(() => {
  claimCall.mockReset().mockResolvedValue(true);
  fetchApi.mockReset();
  vi.stubGlobal("fetch", fetchApi);
  vi.stubEnv("SANDBASE_API_KEY", "test-key");
  vi.stubEnv("SANDBASE_PROFILE_DAILY_LIMIT", "90");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("SandBase Profile provider", () => {
  it("uses a single response with matching public profile data and owned posts", async () => {
    fetchApi.mockResolvedValueOnce(Response.json({ outputs: [{ data: profile }] }));

    const result = await fetchSandbaseProfile("nasa", "lookup", claimCall);

    expect(result).toMatchObject({
      providerCreditsUsed: 0,
      response: {
        ok: true,
        profile: {
          username: "nasa", followers: 100, following: 2, posts: 30,
          recentPosts: [{ id: "one" }, { id: "two" }, { id: "three" }],
        },
      },
    });
    expect(fetchApi).toHaveBeenCalledOnce();
    expect(claimCall).toHaveBeenCalledWith(60);
  });

  it("confirms private accounts and skips incomplete or mismatched data", async () => {
    fetchApi.mockResolvedValueOnce(Response.json([{ data: { ...profile, is_private: true } }]));
    await expect(fetchSandbaseProfile("nasa", "lookup", claimCall)).resolves.toMatchObject({
      response: { ok: false, error: { code: "PRIVATE" } },
    });
    fetchApi.mockResolvedValueOnce(Response.json([{ data: {
      ...profile,
      edge_owner_to_timeline_media: { count: 30, edges: [] },
    } }]));
    await expect(fetchSandbaseProfile("nasa", "lookup", claimCall)).resolves.toBeNull();
    fetchApi.mockResolvedValueOnce(Response.json([{ data: { ...profile, username: "another" } }]));
    await expect(fetchSandbaseProfile("nasa", "lookup", claimCall)).resolves.toBeNull();
  });

  it("leaves the existing provider path available when disabled, over cap or unfunded", async () => {
    vi.stubEnv("SANDBASE_PROFILE_DAILY_LIMIT", "0");
    await expect(fetchSandbaseProfile("nasa", "lookup", claimCall)).resolves.toBeNull();
    expect(claimCall).not.toHaveBeenCalled();

    vi.stubEnv("SANDBASE_PROFILE_DAILY_LIMIT", "10");
    claimCall.mockResolvedValueOnce(false);
    await expect(fetchSandbaseProfile("nasa", "lookup", claimCall)).resolves.toBeNull();
    expect(fetchApi).not.toHaveBeenCalled();

    fetchApi.mockResolvedValueOnce(Response.json({ error: "insufficient funds" }, { status: 402 }));
    await expect(fetchSandbaseProfile("nasa", "lookup", claimCall)).resolves.toBeNull();
    expect(fetchApi).toHaveBeenCalledOnce();
  });

  it("marks timeouts with unknown settlement so another provider is not called for the same lookup", async () => {
    fetchApi.mockResolvedValueOnce(Response.json({}, { status: 504 }));
    await expect(fetchSandbaseProfile("nasa", "lookup", claimCall)).resolves.toMatchObject({
      providerCreditsUsed: null,
      response: { ok: false, error: { code: "UPSTREAM_TIMEOUT" } },
    });
  });
});
