import type { MetadataRoute } from "next";
import { site } from "@/lib/site";
import { locales, defaultLocale, type Locale } from "@/i18n/config";
import {
  allPagePaths,
  isPagePublished,
  getPublishedLocalesForPage,
  type PagePath,
} from "@/lib/i18n/published-pages";

export default function sitemap(): MetadataRoute.Sitemap {
  const sitemap: MetadataRoute.Sitemap = [];

  for (const path of allPagePaths) {
    for (const locale of locales) {
      if (!isPagePublished(locale, path)) continue;

      const localePath = locale === defaultLocale ? path : `/${locale}${path}`;
      const publishedLocales = getPublishedLocalesForPage(path);
      const alternates: Record<string, string> = {};

      for (const altLocale of publishedLocales) {
        const altPath = altLocale === defaultLocale ? path : `/${altLocale}${path}`;
        alternates[altLocale] = `${site.url}${altPath}`;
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
