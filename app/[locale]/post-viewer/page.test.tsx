import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

vi.mock("next-intl/server", async () => {
  const { getT } = await import("@/tests/intl-helpers");
  return {
    getTranslations: (ns: string) => Promise.resolve(getT(ns)),
    getLocale: () => Promise.resolve("en"),
  };
});

vi.mock("@/lib/feature-flags", () => ({
  isFreeTierEnabled: () => Promise.resolve(true),
}));

import { generateMetadata } from "./page";
import { localizedPath } from "@/lib/auth/paths";
import {
  buildPostViewerFaqSchema,
  buildPostViewerWebApplicationSchema,
  POST_VIEWER_DESCRIPTION,
  POST_VIEWER_FAQ,
  POST_VIEWER_TITLE,
} from "@/lib/post/content";

describe("post viewer page", () => {
  it("has self-referencing indexable metadata", async () => {
    const metadata = await generateMetadata({ params: Promise.resolve({ locale: "en" }) });
    expect(metadata.title).toBe(POST_VIEWER_TITLE);
    expect(metadata.title).toBe("Instagram Post Viewer — View Public Instagram Posts & Reels");
    expect(metadata.description).toBe(POST_VIEWER_DESCRIPTION);
    expect(metadata.alternates).toMatchObject({ canonical: "https://scaninsta.com/post-viewer" });
    expect(metadata.robots).toEqual({ index: true, follow: true });
    expect(metadata.openGraph).toMatchObject({ title: POST_VIEWER_TITLE, description: POST_VIEWER_DESCRIPTION, url: "https://scaninsta.com/post-viewer" });
    expect(metadata.twitter).toMatchObject({ title: POST_VIEWER_TITLE, description: POST_VIEWER_DESCRIPTION });
  });

  it("keeps all eight visible FAQ answers identical to FAQPage JSON-LD", () => {
    expect(POST_VIEWER_FAQ).toHaveLength(8);
    const schema = buildPostViewerFaqSchema(true);
    expect(schema.mainEntity).toHaveLength(8);
    POST_VIEWER_FAQ.forEach((item, index) => {
      expect(schema.mainEntity[index].name).toBe(item.question);
      expect(schema.mainEntity[index].acceptedAnswer.text).toBe(item.answer);
    });
  });

  it("uses the localized Instagram highlights viewer body link", () => {
    const source = readFileSync(new URL("./page.tsx", import.meta.url), "utf8");
    expect(source).toContain('localizedPath(locale, "/highlights-viewer")');
    expect(source).toContain('t("comparisonLink2")');
  });

  it("uses shared localized comparison labels instead of hard-coded English rows", () => {
    const source = readFileSync(new URL("./page.tsx", import.meta.url), "utf8");
    expect(source).toContain('getTranslations("comparisonTable")');
    expect(source).toContain('tComparison("toolColumn")');
    expect(source).toContain('<ComparisonTable');
    expect(source).not.toContain('["Install", "Nothing — runs in your browser"');
  });

  it("links the comments section and FAQ to each locale's Comment Viewer", () => {
    const source = readFileSync(new URL("./page.tsx", import.meta.url), "utf8");
    expect(source).toContain('localizedPath(locale, "/comment-viewer")');
    expect(source).toContain('item.key === "q8"');

    expect(localizedPath("en", "/comment-viewer")).toBe("/comment-viewer");
    expect(localizedPath("de", "/comment-viewer")).toBe("/de/comment-viewer");
    expect(localizedPath("fr", "/comment-viewer")).toBe("/fr/comment-viewer");
    expect(localizedPath("pt-br", "/comment-viewer")).toBe("/pt-br/comment-viewer");
  });

  it("links the InstaPV alternative page from the visible-fields section", () => {
    const source = readFileSync(new URL("./page.tsx", import.meta.url), "utf8");
    expect(source).toContain('localizedPath(locale, "/instapv-alternative")');
    expect(source).toContain('t("instapvLink")');
    expect(source).toContain('t("instapvBefore")');
    expect(source).toContain('t("instapvAfter")');
  });

  it("uses a neutral pricing heading and gates the free claim in every locale", () => {
    for (const locale of ["en", "de", "fr", "pt-br"]) {
      const messages = JSON.parse(
        readFileSync(new URL(`../../../messages/${locale}.json`, import.meta.url), "utf8"),
      ) as {
        postViewer: {
          pricingHeading: string;
          pricingBodyFree: string;
          pricingBodyPaid: string;
        };
      };

      expect(messages.postViewer.pricingHeading).toBeTruthy();
      expect(messages.postViewer.pricingBodyFree).toBeTruthy();
      expect(messages.postViewer.pricingBodyPaid).toBeTruthy();
      expect(messages.postViewer.pricingBodyPaid).not.toMatch(/One-Time Pass|Einmal-Pass/i);
      expect(messages.postViewer.pricingBodyPaid).toMatch(/Credits|crédits/i);
    }

    const english = JSON.parse(
      readFileSync(new URL("../../../messages/en.json", import.meta.url), "utf8"),
    ) as { postViewer: Record<string, string> };
    expect(english.postViewer.pricingHeading).toBe("Post Viewer Pricing");
    expect(english.postViewer.pricingBodyPaid).toBe(
      "1 free Post Viewer lookup per UTC day after signing in to ScanInsta. Each additional lookup costs 1 Credit. Extra credit packs: Pack A — {credits1000} for 1,000 Credits; Pack B — {credits2500} for 2,500 Credits.",
    );
  });

  it("keeps the Pricing link without the bottom Try Once button", () => {
    const source = readFileSync(new URL("./page.tsx", import.meta.url), "utf8");
    expect(source).not.toContain("TryOnceLink");
    expect(source).toContain('localizedPath(locale, "/pricing")');
  });

  it("publishes the required WebApplication offer", () => {
    const schema = buildPostViewerWebApplicationSchema(true);
    expect(schema.offers).toEqual({
      "@type": "AggregateOffer", lowPrice: "0", highPrice: "79", offerCount: "4", priceCurrency: "USD",
    });
  });

  it("hides free-tier FAQ and adjusts offers when free tier is disabled", () => {
    const faq = buildPostViewerFaqSchema(false);
    expect(faq.mainEntity).toHaveLength(7);
    expect(faq.mainEntity.every((item: { name: string }) => item.name !== "Is ScanInsta free?")).toBe(true);

    const webApp = buildPostViewerWebApplicationSchema(false);
    expect(webApp.offers.lowPrice).toBe("9");
    expect(webApp.offers.offerCount).toBe("3");
  });
});
