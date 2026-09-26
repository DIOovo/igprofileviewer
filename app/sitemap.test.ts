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
        "/guides",
        "/guides/public-instagram-profile-data",
        "/guides/instagram-profile-research",
    ]);
  });
});
