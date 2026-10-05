import { describe, expect, it } from "vitest";
import sitemap from "./sitemap";

describe("sitemap", () => {
  it("includes the guides URLs", () => {
    const paths = sitemap().map((entry) => new URL(entry.url).pathname);
    expect(paths).toContain("/guides");
    expect(paths).toContain("/guides/public-instagram-profile-data");
    expect(paths).toContain("/guides/instagram-profile-research");
  });

  it("still includes the core pages", () => {
    const paths = sitemap().map((entry) => new URL(entry.url).pathname);
    expect(paths).toEqual([
        "/",
        "/about",
        "/privacy",
        "/terms",
        "/contact",
        "/pricing",
        "/post-viewer",
        "/highlights-viewer",
        "/anonymous-story-viewer",
        "/guides",
        "/guides/public-instagram-profile-data",
        "/guides/instagram-profile-research",
    ]);
  });

  it("publishes the post viewer weekly with priority 0.8", () => {
    const entry = sitemap().find((item) => new URL(item.url).pathname === "/post-viewer");
    expect(entry).toMatchObject({ changeFrequency: "weekly", priority: 0.8 });
  });

  it("publishes the highlights viewer weekly with priority 0.8", () => {
    const entry = sitemap().find((item) => new URL(item.url).pathname === "/highlights-viewer");
    expect(entry).toMatchObject({ changeFrequency: "weekly", priority: 0.8 });
  });

  it("publishes the anonymous Story viewer weekly with priority 0.8", () => {
    const entry = sitemap().find((item) => new URL(item.url).pathname === "/anonymous-story-viewer");
    expect(entry).toMatchObject({ changeFrequency: "weekly", priority: 0.8 });
  });
});
