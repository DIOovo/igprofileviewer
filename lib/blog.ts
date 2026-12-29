import type { Metadata } from "next";
import { site } from "@/lib/site";
import viewProfileWithoutLogin from "./blog/how-to-view-instagram-profile-without-login";
import privateAccountsShowNothing from "./blog/why-private-instagram-accounts-show-nothing";
import viewStoriesWithoutAccount from "./blog/how-to-view-instagram-stories-without-account";
import whyStoriesDisappear from "./blog/why-instagram-stories-disappear-after-24-hours";
import watchHighlightsWithoutAccount from "./blog/how-to-watch-instagram-highlights-without-account";
import readCommentsWithoutAccount from "./blog/how-to-read-instagram-comments-without-account";
import openPostFromLink from "./blog/how-to-open-an-instagram-post-from-a-link";
import viewerVsFakeAccount from "./blog/instagram-viewer-vs-fake-account";
import viewerLimits from "./blog/what-instagram-viewers-cannot-show";

export type BlogParagraph = string | readonly (string | { href: string; label: string })[];

export interface BlogPost {
  slug: string;
  title: string;
  description: string;
  published: string;
  modified?: string;
  intro: BlogParagraph;
  sections: readonly { heading: string; paragraphs: readonly BlogParagraph[] }[];
}

export const blogPosts: readonly BlogPost[] = [
  viewerLimits,
  viewerVsFakeAccount,
  openPostFromLink,
  readCommentsWithoutAccount,
  watchHighlightsWithoutAccount,
  whyStoriesDisappear,
  viewStoriesWithoutAccount,
  privateAccountsShowNothing,
  viewProfileWithoutLogin,
].sort((a, b) => b.published.localeCompare(a.published));

export const blogAuthor = "ScanInsta Editorial";

export function buildBlogMetadata(path: string, title: string, description: string, type: "website" | "article", options: { noindex?: boolean; image?: string } = {}): Metadata {
  const url = `${site.url}${path}`;
  return {
    title,
    description,
    alternates: { canonical: url, languages: { en: url, "x-default": url } },
    robots: { index: !options.noindex, follow: true },
    openGraph: { type, url, title, description, locale: "en", siteName: site.name,
      ...(options.image ? { images: [new URL(options.image, site.url).href] } : {}),
    },
    twitter: { card: "summary", title, description },
  };
}

export function formatBlogDate(date: string): string {
  return new Intl.DateTimeFormat("en", { dateStyle: "long", timeZone: "UTC" }).format(new Date(date));
}
