import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchSandbaseProfile, fetchSandbaseStories } from "./sandbase";

const claimCall = vi.fn();
const fetchApi = vi.fn();

const profile = {
  username: "nasa",
  pk: "11",
  full_name: "NASA",
  is_private: false,
  follower_count: 100,
  following_count: 2,
  media_count: 30,
};
const feed = {
  user: { username: "nasa", pk: "11", is_private: false },
  items: ["one", "two", "three", "different-owner"].map((id) => ({
    id,
    code: id,
    image_versions2: { candidates: [{ url: `https://cdninstagram.example/${id}.jpg` }] },
    user: { username: id === "different-owner" ? "another" : "nasa", pk: "11" },
  })),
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
  it("claims both requests separately and maps only posts from the matching public account", async () => {
    fetchApi
      .mockResolvedValueOnce(Response.json({ outputs: [{ data: profile }] }))
      .mockResolvedValueOnce(Response.json({ outputs: [{ data: { data: feed } }] }));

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
    expect(fetchApi).toHaveBeenCalledTimes(2);
    expect(String(fetchApi.mock.calls[0][0])).toMatch(/v2\/user-info$/);
    expect(String(fetchApi.mock.calls[1][0])).toMatch(/v2\/user-posts$/);
    expect(claimCall).toHaveBeenCalledTimes(2);
    expect(claimCall).toHaveBeenCalledWith(60);
  });

  it("confirms private accounts and skips incomplete or mismatched data", async () => {
    fetchApi.mockResolvedValueOnce(Response.json([{ data: { ...profile, is_private: true } }]));
    await expect(fetchSandbaseProfile("nasa", "lookup", claimCall)).resolves.toMatchObject({
      response: { ok: false, error: { code: "PRIVATE" } },
    });
    fetchApi
      .mockResolvedValueOnce(Response.json([{ data: profile }]))
      .mockResolvedValueOnce(Response.json([{ data: { ...feed, items: [] } }]));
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

  it("falls back if the second upstream call cannot be reserved or the feed identity differs", async () => {
    fetchApi.mockResolvedValueOnce(Response.json({ data: profile }));
    claimCall.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    await expect(fetchSandbaseProfile("nasa", "lookup", claimCall)).resolves.toBeNull();
    expect(fetchApi).toHaveBeenCalledOnce();

    fetchApi
      .mockResolvedValueOnce(Response.json({ data: profile }))
      .mockResolvedValueOnce(Response.json({ data: { ...feed, user: { username: "nasa", pk: "22" } } }));
    await expect(fetchSandbaseProfile("nasa", "lookup", claimCall)).resolves.toBeNull();
  });

  it("allows fallback after a timeout without retrying SandBase or reclaiming its attempt", async () => {
    fetchApi.mockResolvedValueOnce(Response.json({}, { status: 504 }));
    await expect(fetchSandbaseProfile("nasa", "lookup", claimCall)).resolves.toBeNull();
    expect(claimCall).toHaveBeenCalledOnce();
    expect(fetchApi).toHaveBeenCalledOnce();
  });
});


describe("SandBase Stories provider", () => {
  it("uses the separate Stories limit and returns only active public media", async () => {
    vi.stubEnv("SANDBASE_STORIES_DAILY_LIMIT", "20");
    const now = Math.floor(Date.now() / 1_000);
    const story = {
      id: "public-image",
      media_type: 1,
      taken_at: now - 100,
      expiring_at: now + 100,
      image_versions: { items: [{ url: "https://cdninstagram.example/story.jpg" }] },
    };
    const items = [
      story,
      { ...story, id: "expired", expiring_at: now - 1 },
      { ...story, id: "restricted", is_close_friends: true },
    ];
    fetchApi.mockResolvedValueOnce(Response.json({ outputs: [{ data: {
      items, count: items.length,
      additional_data: { user: { username: "nasa", is_private: false } },
    } }] }));
    await expect(fetchSandbaseStories("nasa", "lookup", claimCall)).resolves.toMatchObject({
      response: { ok: true, status: "ACTIVE_STORIES", stories: [{ id: "public-image" }] },
      providerCreditsUsed: 0,
    });
    expect(claimCall).toHaveBeenCalledExactlyOnceWith(20);
  });

  it("does not treat an unverified empty result as a public account with no Stories", async () => {
    vi.stubEnv("SANDBASE_STORIES_DAILY_LIMIT", "20");
    fetchApi.mockResolvedValueOnce(Response.json({ data: { items: [] } }));
    await expect(fetchSandbaseStories("nasa", "lookup", claimCall)).resolves.toBeNull();
  });
});
