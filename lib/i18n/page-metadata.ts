import type { Metadata } from "next";
import { localeLangTags, type Locale } from "@/i18n/config";
import { site } from "@/lib/site";
import {
  isPagePublished,
  getPublishedLocalesForPage,
  type PagePath,
} from "./published-pages";

export function buildPageMetadata(options: {
  locale: Locale;
  path: PagePath;
  title: string;
  description: string;
  openGraph?: Partial<Metadata["openGraph"]>;
  twitter?: Partial<Metadata["twitter"]>;
}): Metadata {
  const { locale, path, title, description, openGraph, twitter } = options;

  const published = isPagePublished(locale, path);
  const publishedLocales = getPublishedLocalesForPage(path);

  const canonicalPath = path;
  const canonicalUrl = `${site.url}${locale === "en" ? canonicalPath : `/${locale}${canonicalPath}`}`;

  const languages: Record<string, string> = {};
  if (published) {
    languages["x-default"] = `${site.url}${canonicalPath}`;
    for (const altLocale of publishedLocales) {
      const altPath = altLocale === "en" ? canonicalPath : `/${altLocale}${canonicalPath}`;
      languages[localeLangTags[altLocale]] = `${site.url}${altPath}`;
    }
  }

  return {
    title,
    description,
    alternates: {
      canonical: canonicalUrl,
      languages: Object.keys(languages).length > 0 ? languages : undefined,
    },
    openGraph: {
      ...openGraph,
      url: canonicalUrl,
      title,
      description,
      siteName: site.name,
      locale: locale === "pt-br" ? "pt_BR" : locale,
    },
    twitter: {
      card: "summary_large_image",
      ...twitter,
      title,
      description,
    },
    robots: published
      ? { index: true, follow: true }
      : { index: false, follow: true },
  };
}
