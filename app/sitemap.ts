import type { MetadataRoute } from "next";
import { bridgeDate } from "@/lib/blog/record";
import { listPublicBlogPosts } from "@/lib/blog/store";
import { site } from "@/lib/site";
import { locales, localeLangTags } from "@/i18n/config";
import { localizedPath } from "@/lib/auth/paths";
import {
  allPagePaths,
  isPagePublished,
  getPublishedLocalesForPage,
  type PagePath,
} from "@/lib/i18n/published-pages";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const sitemap: MetadataRoute.Sitemap = [];

  for (const path of allPagePaths) {
    for (const locale of locales) {
      if (!isPagePublished(locale, path)) continue;

      const localePath = localizedPath(locale, path);
      const publishedLocales = getPublishedLocalesForPage(path);
      const alternates: Record<string, string> = {
        "x-default": `${site.url}${localizedPath("en", path)}`,
      };

      for (const altLocale of publishedLocales) {
        const altPath = localizedPath(altLocale, path);
        alternates[localeLangTags[altLocale]] = `${site.url}${altPath}`;
      }

      sitemap.push({
        url: `${site.url}${localePath}`,
        changeFrequency: getChangeFrequency(path),
        priority: getPriority(path),
        alternates: {
          languages: alternates,
        },
      });
    }
  }

  const blogEntries = (await listPublicBlogPosts(true)).map((post) => ({
    url: `${site.url}/blog/${post.slug}`,
    lastModified: bridgeDate(post.updated_at),
  }));
  const latestBlogChange = blogEntries.map(({ lastModified }) => lastModified).sort().at(-1);

  for (const entry of [{ url: `${site.url}/blog`, lastModified: latestBlogChange }, ...blogEntries]) {
    sitemap.push({
      ...entry,
      alternates: { languages: { en: entry.url, "x-default": entry.url } },
    });
  }

  return sitemap;
}

function getChangeFrequency(path: PagePath): "daily" | "weekly" | "monthly" {
  if (path === "/" || path === "/post-viewer" || path === "/comment-viewer" || path === "/highlights-viewer" || path === "/anonymous-story-viewer") {
    return "weekly";
  }
  return "monthly";
}

function getPriority(path: PagePath): number {
  if (path === "/") return 1;
  if (path === "/post-viewer" || path === "/comment-viewer" || path === "/highlights-viewer" || path === "/anonymous-story-viewer") return 0.8;
  return 0.5;
}
