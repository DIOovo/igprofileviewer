import { type Locale } from "@/i18n/config";

export type PagePath =
  | "/"
  | "/about"
  | "/privacy"
  | "/terms"
  | "/contact"
  | "/pricing"
  | "/post-viewer"
  | "/comment-viewer"
  | "/follower-tracker"
  | "/highlights-viewer"
  | "/anonymous-story-viewer"
  | "/instapv-alternative"
  | "/guides"
  | "/guides/public-instagram-profile-data"
  | "/guides/instagram-profile-research";

export const allPagePaths: PagePath[] = [
  "/",
  "/about",
  "/privacy",
  "/terms",
  "/contact",
  "/pricing",
  "/post-viewer",
  "/comment-viewer",
  "/follower-tracker",
  "/highlights-viewer",
  "/anonymous-story-viewer",
  "/instapv-alternative",
  "/guides",
  "/guides/public-instagram-profile-data",
  "/guides/instagram-profile-research",
];

const publishedPages: Record<Locale, PagePath[]> = {
  en: allPagePaths,
  de: ["/", "/post-viewer", "/comment-viewer", "/highlights-viewer", "/anonymous-story-viewer", "/pricing", "/follower-tracker"],
  fr: ["/", "/post-viewer", "/comment-viewer", "/highlights-viewer", "/anonymous-story-viewer", "/pricing", "/follower-tracker"],
  "pt-br": ["/", "/post-viewer", "/comment-viewer", "/highlights-viewer", "/anonymous-story-viewer", "/pricing", "/follower-tracker"],
  es: ["/", "/anonymous-story-viewer", "/follower-tracker"],
};

const hiddenSpanishNavigationPaths = new Set([
  "/post-viewer",
  "/comment-viewer",
  "/highlights-viewer",
  "/instapv-alternative",
]);

export function isNavigationLinkVisible(locale: string, path: string): boolean {
  return locale !== "es" || !hiddenSpanishNavigationPaths.has(path);
}

export function isPagePublished(locale: Locale, path: PagePath): boolean {
  return publishedPages[locale]?.includes(path) ?? false;
}

export function getPublishedPagesForLocale(locale: Locale): PagePath[] {
  return publishedPages[locale] ?? [];
}

export function getPublishedLocalesForPage(path: PagePath): Locale[] {
  return (Object.entries(publishedPages) as [Locale, PagePath[]][])
    .filter(([, pages]) => pages.includes(path))
    .map(([locale]) => locale);
}

export function extractPagePath(pathname: string): PagePath | null {
  const normalized = pathname.replace(/\/$/, "") || "/";
  if (allPagePaths.includes(normalized as PagePath)) {
    return normalized as PagePath;
  }
  return null;
}
