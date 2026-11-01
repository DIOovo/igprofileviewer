import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { generateMetadata } from "./page";
import sitemap from "../../sitemap";

describe("InstaPV alternative page", () => {
  it("publishes English metadata with a self-canonical and no localized alternates", async () => {
    const metadata = await generateMetadata({ params: Promise.resolve({ locale: "en" }) });
    expect(metadata.title).toBe("InstaPV Down? What Happened & 5 Working Alternatives");
    expect(metadata.description).toBe(
      "instapv.com no longer loads. Here's what happened to InstaPV, which domain is official, and 5 working alternatives — free, no Instagram login.",
    );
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
    expect(source).toContain('localizedPath(locale, "/")');
    expect(source).toContain('localizedPath(locale, "/anonymous-story-viewer")');
    expect(source).toContain('localizedPath(locale, "/highlights-viewer")');
    expect(source).toContain('localizedPath(locale, "/pricing")');
    expect(source).toContain("ScanInsta Pricing");
  });

  it("lists all four competing domains with claims separated from observations", () => {
    const source = readFileSync(new URL("./page.tsx", import.meta.url), "utf8");
    for (const domain of ["instapv.com", "instapv.ai", "pvstory.com", "instapviewer.com"]) {
      expect(source).toContain(domain);
    }
    expect(source).toContain("What the website claims");
    expect(source).toContain("What was observed");
    expect(source).toContain(
      "We do not judge which party is the &quot;real official InstaPV&quot;; we only list each party&apos;s public claims and our observed results.",
    );
    expect(source).not.toContain("February 11");
  });

  it("keeps the comparison table to ten columns with verified and Not verified cells", () => {
    const source = readFileSync(new URL("./page.tsx", import.meta.url), "utf8");
    expect(source).toContain("Recent followed");
    expect(source).toContain("Followers & Following");
    expect(source).toContain("Not verified");
    expect(source).toContain("Not supported");
    expect(source).not.toContain("AnonyIG");
    expect(source).not.toContain("Picuki");
  });
});
