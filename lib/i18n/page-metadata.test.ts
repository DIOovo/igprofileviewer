import { describe, expect, it } from "vitest";
import { buildPageMetadata } from "./page-metadata";
import { allPagePaths, isPagePublished } from "./published-pages";

const base = {
  title: "Test",
  description: "Test description",
};

describe("buildPageMetadata", () => {
  it("sets index, follow for published pages", () => {
    const metadata = buildPageMetadata({ ...base, locale: "en", path: "/" });
    expect(metadata.robots).toEqual({ index: true, follow: true });
  });

  it("sets noindex, follow for non-published locale pages", () => {
    const metadata = buildPageMetadata({ ...base, locale: "de", path: "/about" });
    expect(metadata.robots).toEqual({ index: false, follow: true });
  });

  it("includes hreflang alternates only for published pages", () => {
    const published = buildPageMetadata({ ...base, locale: "en", path: "/pricing" });
    expect(published.alternates?.languages).toBeDefined();
    expect(Object.keys(published.alternates!.languages!).length).toBeGreaterThan(1);

    const unpublished = buildPageMetadata({ ...base, locale: "de", path: "/about" });
    expect(unpublished.alternates?.languages).toBeUndefined();
  });

  it("sets correct canonical URL for each locale", () => {
    const en = buildPageMetadata({ ...base, locale: "en", path: "/contact" });
    expect(en.alternates?.canonical).toBe("https://scaninsta.com/contact");

    const de = buildPageMetadata({ ...base, locale: "de", path: "/contact" });
    expect(de.alternates?.canonical).toBe("https://scaninsta.com/de/contact");
  });

  it("uses canonical homepage URLs without trailing slashes after locale prefixes", () => {
    const en = buildPageMetadata({ ...base, locale: "en", path: "/" });
    expect(en.alternates?.canonical).toBe("https://scaninsta.com/");

    for (const locale of ["de", "fr", "pt-br", "es"] as const) {
      const metadata = buildPageMetadata({ ...base, locale, path: "/" });
      expect(metadata.alternates?.canonical).toBe(`https://scaninsta.com/${locale}`);
      expect(metadata.openGraph).toMatchObject({ url: `https://scaninsta.com/${locale}` });
      expect(metadata.alternates?.languages).toMatchObject({
        "x-default": "https://scaninsta.com/",
        en: "https://scaninsta.com/",
        de: "https://scaninsta.com/de",
        fr: "https://scaninsta.com/fr",
        "pt-br": "https://scaninsta.com/pt-br",
        es: "https://scaninsta.com/es",
      });
    }
  });

  it("all EN pages in allPagePaths are published", () => {
    for (const path of allPagePaths) {
      const metadata = buildPageMetadata({ ...base, locale: "en", path });
      expect(metadata.robots).toEqual({ index: true, follow: true });
    }
  });

  it("non-EN locales get noindex for pages not in their published list", () => {
    for (const locale of ["de", "fr", "pt-br", "es"] as const) {
      for (const path of allPagePaths) {
        const metadata = buildPageMetadata({ ...base, locale, path });
        if (isPagePublished(locale, path)) {
          expect(metadata.robots).toEqual({ index: true, follow: true });
        } else {
          expect(metadata.robots).toEqual({ index: false, follow: true });
        }
      }
    }
  });
});
