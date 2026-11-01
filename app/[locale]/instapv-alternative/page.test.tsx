import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { generateMetadata } from "./page";
import sitemap from "../../sitemap";

describe("InstaPV alternative page", () => {
  it("publishes English metadata with a self-canonical and no localized alternates", async () => {
    const metadata = await generateMetadata({ params: Promise.resolve({ locale: "en" }) });
    expect(metadata.title).toBe("InstaPV Down? What Happened & 5 Working Alternatives");
    expect(metadata.alternates).toEqual({
      canonical: "https://scaninsta.com/instapv-alternative",
      languages: {
        "x-default": "https://scaninsta.com/instapv-alternative",
        en: "https://scaninsta.com/instapv-alternative",
      },
    });
    expect(metadata.robots).toEqual({ index: true, follow: true });
  });

  it("keeps untranslated locale routes out of the index", async () => {
    const metadata = await generateMetadata({ params: Promise.resolve({ locale: "de" }) });
    expect(metadata.robots).toEqual({ index: false, follow: true });
    expect(metadata.alternates?.languages).toBeUndefined();
  });

  it("adds only the English URL to the sitemap", () => {
    const paths = sitemap().map((entry) => new URL(entry.url).pathname);
    expect(paths).toContain("/instapv-alternative");
    expect(paths).not.toContain("/de/instapv-alternative");
    expect(paths).not.toContain("/fr/instapv-alternative");
    expect(paths).not.toContain("/pt-br/instapv-alternative");
  });

  it("includes the FAQ schema, cautious domain claims, and localized internal links", () => {
    const source = readFileSync(new URL("./page.tsx", import.meta.url), "utf8");
    expect(source).toContain('"@type": "FAQPage"');
    expect(source).toContain("competing claims");
    expect(source).toContain('localizedPath(locale, "/anonymous-story-viewer")');
    expect(source).toContain('localizedPath(locale, "/pricing")');
  });
});
