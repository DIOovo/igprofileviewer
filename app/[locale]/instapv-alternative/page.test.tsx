import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { generateMetadata } from "./page";
import sitemap from "../../sitemap";

describe("InstaPV alternative page", () => {
  it("publishes English metadata with a self-canonical and no localized alternates", async () => {
    const metadata = await generateMetadata({ params: Promise.resolve({ locale: "en" }) });
    expect(metadata.title).toBe("InstaPV Down? What Happened & 5 Working Alternatives");
    expect(metadata.description).toBe(
      "instapv.com no longer loads. Here's what happened to InstaPV, which domains claim to be official, and 5 working alternatives — free, no Instagram login.",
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

  it("keeps untranslated locale routes out of the index with the English canonical", async () => {
    for (const locale of ["de", "fr", "pt-br"]) {
      const metadata = await generateMetadata({ params: Promise.resolve({ locale }) });
      expect(metadata.robots).toEqual({ index: false, follow: true });
      expect(metadata.alternates).toEqual({ canonical: "https://scaninsta.com/instapv-alternative" });
    }
  });

  it("adds only the English URL to the sitemap", async () => {
    const paths = (await sitemap()).map((entry) => new URL(entry.url).pathname);
    expect(paths).toContain("/instapv-alternative");
    expect(paths).not.toContain("/de/instapv-alternative");
    expect(paths).not.toContain("/fr/instapv-alternative");
    expect(paths).not.toContain("/pt-br/instapv-alternative");
  });

  it("keeps the required H2 order and the FAQ schema with localized internal links", () => {
    const source = readFileSync(new URL("./page.tsx", import.meta.url), "utf8");
    const h2s = [...source.matchAll(/<SectionTitle>([\s\S]*?)<\/SectionTitle>/g)].map((m) => m[1]);
    expect(h2s).toEqual([
      "What Happened to InstaPV?",
      "Which InstaPV Domain Is Official? Three Claims, One Timeline",
      "Does InstaPV Still Work in 2026? (Tested 2026-11-01)",
      "5 Working Alternatives Compared",
      "Why Anonymous IG Viewers Keep Changing Domains",
      "Is It Safe to Use InstaPV or Its Copies?",
      "FAQ",
    ]);
    expect(source).toContain('"@type": "FAQPage"');
    expect(source).toContain("Which InstaPV website is real?");
    expect(source).toContain("Is PV Story the real InstaPV?");
    expect(source).toContain("Can I see private accounts with these tools?");
    expect(source).toContain("competing claims");
    expect(source).toContain('localizedPath(locale, "/")');
    expect(source).toContain('localizedPath(locale, "/anonymous-story-viewer")');
    expect(source).toContain('localizedPath(locale, "/highlights-viewer")');
    expect(source).toContain('localizedPath(locale, "/comment-viewer")');
    expect(source).toContain('localizedPath(locale, "/post-viewer")');
    expect(source).toContain('localizedPath(locale, "/pricing")');
    expect(source).toContain("ScanInsta Pricing");
    expect(source).toContain("check what a free lookup includes");
    expect(source).toContain('mainEntityOfPage: `${site.url}${path}`');
  });

  it("lists all four domains with registration dates, sourced claims, and the required conclusion", () => {
    const source = readFileSync(new URL("./page.tsx", import.meta.url), "utf8");
    for (const domain of ["instapv.com", "instapv.ai", "pvstory.com", "instapviewer.com"]) {
      expect(source).toContain(domain);
    }
    for (const date of ["2024-01-21", "2026-02-10", "2026-05-04", "2030-01-21"]) {
      expect(source).toContain(date);
    }
    expect(source).not.toContain("2026-07-03");
    expect(source).toContain("registration date not verifiable via public WHOIS");
    expect(source).toContain("rdap.verisign.com");
    expect(source).toContain("rdap.identitydigital.services");
    expect(source).toContain("ipaddress.com/website/instapv.com");
    expect(source).toContain("hypestat.com/info/pvstory.com");
    expect(source).toContain("scamadviser.com/check-website/instapv.ai");
    expect(source).toContain("instapv.ai/support/faq");
    expect(source).toContain("blog.dolphinradar.com/instagram-tracking-blog");
    expect(source).toContain("Multiple websites currently use the InstaPV name");
    expect(source).toContain("due to circumstances beyond our control");
    expect(source).toContain(
      "We do not judge which party is the &quot;real official InstaPV&quot;; we only list their public statements, domain registration dates, and observed availability so you can make your own assessment.",
    );
  });

  it("keeps the domain status table with the eight required columns", () => {
    const source = readFileSync(new URL("./page.tsx", import.meta.url), "utf8");
    for (const header of ["Domain", "Registered", "HTTP status", "Stories", "Profiles", "Highlights", "Follower tracking", "Login required"]) {
      expect(source).toContain(`"${header}"`);
    }
    expect(source).toContain("Unavailable / Not tested");
    expect(source).toContain("Not assessed");
    expect(source).toContain("Login and subscription system");
  });

  it("keeps the comparison table to ten columns with verified and Not verified cells", () => {
    const source = readFileSync(new URL("./page.tsx", import.meta.url), "utf8");
    expect(source).toContain("Recent followed");
    expect(source).toContain("Followers & Following");
    expect(source).toContain("Not verified");
    expect(source).toContain("Not supported");
    expect(source).toContain("List order does not establish follow dates");
    expect(source).not.toContain("AnonyIG");
    expect(source).not.toContain("Picuki");
  });

  it("matches Inflact free limits to its 2026-11-02 pricing table", () => {
    const source = readFileSync(new URL("./page.tsx", import.meta.url), "utf8");
    expect(source).not.toContain("3 content views");
    expect(source).toContain("Published: 1 profile view/day (7 total); 7 content views/day; no downloads");
    expect(source).toContain("pricing table (checked November 2, 2026)");
    expect(source).toContain("capped at 7 free profile views in total");
    expect(source).toContain("content downloads are not included in the free tier");
    expect(source).toContain("Premium plans lift those limits to Unlimited, are listed at $7.8/month");
    expect(source).toContain("Updated November 2, 2026");
    expect(source).not.toContain("Updated November 1, 2026");
  });
});
