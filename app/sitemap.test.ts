import { describe, expect, it } from "vitest";
import { blogPosts } from "@/lib/blog";
import { comparisonPaths } from "@/lib/viewer-comparisons";
import sitemap from "./sitemap";

describe("sitemap", () => {
  it("includes English URLs and published localized pages", async () => {
    const paths = (await sitemap()).map((entry) => new URL(entry.url).pathname);
    expect(paths).toContain("/");
    expect(paths).toContain("/about");
    expect(paths).toContain("/pricing");
    expect(paths).toContain("/post-viewer");
    expect(paths.filter((path) => path.endsWith("/tagged-viewer"))).toEqual(["/tagged-viewer"]);
    expect(paths).toContain("/comment-viewer");
    expect(paths.filter((path) => path.endsWith("/instagram-comments-export"))).toEqual(["/instagram-comments-export"]);
    expect(paths).toContain("/highlights-viewer");
    expect(paths).toContain("/anonymous-story-viewer");
    expect(paths).toContain("/instapv-alternative");
    expect(paths).toContain("/de");
    expect(paths).toContain("/fr");
    expect(paths).toContain("/pt-br");
    expect(paths).toContain("/es");
    expect(paths).toContain("/de/post-viewer");
    expect(paths).toContain("/fr/post-viewer");
    expect(paths).toContain("/pt-br/post-viewer");
    expect(paths).toContain("/de/comment-viewer");
    expect(paths).toContain("/fr/comment-viewer");
    expect(paths).toContain("/pt-br/comment-viewer");
    expect(paths).toContain("/de/highlights-viewer");
    expect(paths).toContain("/fr/highlights-viewer");
    expect(paths).toContain("/pt-br/highlights-viewer");
    expect(paths).toContain("/de/anonymous-story-viewer");
    expect(paths).toContain("/fr/anonymous-story-viewer");
    expect(paths).toContain("/pt-br/anonymous-story-viewer");
    expect(paths).toContain("/es/anonymous-story-viewer");
    expect(paths).toContain("/de/pricing");
    expect(paths).toContain("/fr/pricing");
    expect(paths).toContain("/pt-br/pricing");
    expect(paths).not.toContain("/de/about");
    expect(paths).not.toContain("/fr/about");
    expect(paths).not.toContain("/pt-br/about");
    expect(paths).not.toContain("/es/pricing");
    expect(paths).not.toContain("/es/post-viewer");
    expect(paths).not.toContain("/es/comment-viewer");
    expect(paths).not.toContain("/es/highlights-viewer");
  });

  it("lists the canonical site and blog URLs and excludes Follower Tracker across all locales", async () => {
    const entries = await sitemap();
    expect(entries).toHaveLength(37 + blogPosts.length + comparisonPaths.length);
    const sitemapUrls = entries.flatMap(({ url, alternates }) => [
      url,
      ...Object.values(alternates?.languages ?? {}),
    ]);

    for (const url of sitemapUrls) {
      if (url === undefined) throw new Error("Sitemap entry is missing a URL");
      const { pathname } = new URL(url);
      expect(pathname).not.toMatch(/\/follower-tracker\/?$/);
      expect(pathname === "/" || !pathname.endsWith("/")).toBe(true);
    }
  });

  it("automatically publishes the English blog and article dates", async () => {
    const entries = (await sitemap()).filter(({ url }) => /^\/blog(?:\/|$)/.test(new URL(url).pathname));
    expect(entries).toHaveLength(blogPosts.length + 1);
    for (const post of blogPosts) {
      const url = `https://scaninsta.com/blog/${post.slug}`;
      expect(entries).toContainEqual({
        url,
        lastModified: post.modified ?? post.published,
        alternates: { languages: { en: url, "x-default": url } },
      });
    }
    expect(entries[0]).toMatchObject({
      url: "https://scaninsta.com/blog",
      lastModified: blogPosts.map((post) => post.modified ?? post.published).sort().at(-1),
    });
    expect((await sitemap()).some(({ url }) => /^\/(de|fr|pt-br|es)\/blog(?:\/|$)/.test(new URL(url).pathname))).toBe(false);
  });

  it("publishes the viewer comparisons and hub in English only", async () => {
    const entries = (await sitemap()).filter(({ url }) => /\/vs(?:\/|$)/.test(new URL(url).pathname));
    expect(entries.map(({ url }) => new URL(url).pathname)).toEqual(comparisonPaths);
    for (const { url, alternates } of entries) {
      expect(alternates?.languages).toEqual({ en: url, "x-default": url });
    }
  });

  it("includes all four locale alternates for viewer tools", async () => {
    const entry = (await sitemap()).find((item) => new URL(item.url).pathname === "/post-viewer");
    expect(entry?.alternates?.languages).toMatchObject({
      "x-default": "https://scaninsta.com/post-viewer",
      en: "https://scaninsta.com/post-viewer",
      de: "https://scaninsta.com/de/post-viewer",
      fr: "https://scaninsta.com/fr/post-viewer",
      "pt-br": "https://scaninsta.com/pt-br/post-viewer",
    });
  });

  it("includes all four locale alternates for pricing", async () => {
    const entry = (await sitemap()).find((item) => new URL(item.url).pathname === "/pricing");
    expect(entry?.alternates?.languages).toMatchObject({
      "x-default": "https://scaninsta.com/pricing",
      en: "https://scaninsta.com/pricing",
      de: "https://scaninsta.com/de/pricing",
      fr: "https://scaninsta.com/fr/pricing",
      "pt-br": "https://scaninsta.com/pt-br/pricing",
    });
  });

  it("includes all four locale alternates for the homepage", async () => {
    const entry = (await sitemap()).find((item) => new URL(item.url).pathname === "/");
    expect(entry?.alternates?.languages).toMatchObject({
      "x-default": "https://scaninsta.com/",
      en: "https://scaninsta.com/",
      de: "https://scaninsta.com/de",
      fr: "https://scaninsta.com/fr",
      "pt-br": "https://scaninsta.com/pt-br",
      es: "https://scaninsta.com/es",
    });
  });

  it("publishes the post viewer weekly with priority 0.8", async () => {
    const entry = (await sitemap()).find((item) => new URL(item.url).pathname === "/post-viewer");
    expect(entry).toMatchObject({ changeFrequency: "weekly", priority: 0.8 });
  });

  it("publishes the comment viewer weekly with priority 0.8", async () => {
    const entry = (await sitemap()).find((item) => new URL(item.url).pathname === "/comment-viewer");
    expect(entry).toMatchObject({ changeFrequency: "weekly", priority: 0.8 });
    expect(entry?.alternates?.languages).toMatchObject({
      "x-default": "https://scaninsta.com/comment-viewer",
      en: "https://scaninsta.com/comment-viewer",
      de: "https://scaninsta.com/de/comment-viewer",
      fr: "https://scaninsta.com/fr/comment-viewer",
      "pt-br": "https://scaninsta.com/pt-br/comment-viewer",
    });
  });

  it("publishes the highlights viewer weekly with priority 0.8", async () => {
    const entry = (await sitemap()).find((item) => new URL(item.url).pathname === "/highlights-viewer");
    expect(entry).toMatchObject({ changeFrequency: "weekly", priority: 0.8 });
  });

  it("publishes the anonymous Story viewer weekly with priority 0.8", async () => {
    const entry = (await sitemap()).find((item) => new URL(item.url).pathname === "/anonymous-story-viewer");
    expect(entry).toMatchObject({ changeFrequency: "weekly", priority: 0.8 });
    expect(entry?.alternates?.languages).toMatchObject({
      "x-default": "https://scaninsta.com/anonymous-story-viewer",
      en: "https://scaninsta.com/anonymous-story-viewer",
      de: "https://scaninsta.com/de/anonymous-story-viewer",
      fr: "https://scaninsta.com/fr/anonymous-story-viewer",
      "pt-br": "https://scaninsta.com/pt-br/anonymous-story-viewer",
      es: "https://scaninsta.com/es/anonymous-story-viewer",
    });
  });
});
