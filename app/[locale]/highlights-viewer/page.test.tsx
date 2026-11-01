import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

vi.mock("next-intl/server", async () => {
  const { getT } = await import("@/tests/intl-helpers");
  return {
    getTranslations: (ns: string) => Promise.resolve(getT(ns)),
    getLocale: () => Promise.resolve("en"),
  };
});

vi.mock("@/components/HighlightsViewerTool", () => ({
  default: () => <div>Highlights lookup form</div>,
}));

vi.mock("@/lib/feature-flags", () => ({
  isFreeTierEnabled: () => Promise.resolve(true),
}));

import { generateMetadata } from "./page";
import {
  HIGHLIGHTS_EXAMPLE,
  HIGHLIGHTS_SEO_SECTION_KEYS,
  HIGHLIGHTS_VIEWER_DESCRIPTION,
  HIGHLIGHTS_VIEWER_FAQ,
  HIGHLIGHTS_VIEWER_TITLE,
  buildHighlightsFaqSchema,
  buildHighlightsViewerFaqSchema,
  buildHighlightsViewerWebApplicationSchema,
} from "@/lib/highlights/content";
import en from "@/messages/en.json";
import de from "@/messages/de.json";
import fr from "@/messages/fr.json";
import ptBr from "@/messages/pt-br.json";

describe("Highlights Viewer page", () => {
  it("publishes the required metadata, canonical, robots, and H1", async () => {
    const metadata = await generateMetadata({ params: Promise.resolve({ locale: "en" }) });
    expect(metadata.title).toBe(HIGHLIGHTS_VIEWER_TITLE);
    expect(metadata.description).toBe(HIGHLIGHTS_VIEWER_DESCRIPTION);
    expect(metadata.alternates).toMatchObject({ canonical: "https://scaninsta.com/highlights-viewer" });
    expect(metadata.robots).toEqual({ index: true, follow: true });
    expect(metadata.openGraph).toMatchObject({ title: HIGHLIGHTS_VIEWER_TITLE, description: HIGHLIGHTS_VIEWER_DESCRIPTION, url: "https://scaninsta.com/highlights-viewer" });
    expect(metadata.twitter).toMatchObject({ title: HIGHLIGHTS_VIEWER_TITLE, description: HIGHLIGHTS_VIEWER_DESCRIPTION });
  });

  it("uses four distinct local static images for the verified example", () => {
    const coverSources = HIGHLIGHTS_EXAMPLE.covers.map((cover) => cover.src);
    const allSources = [...coverSources, HIGHLIGHTS_EXAMPLE.expanded.src];
    expect(new Set(coverSources).size).toBe(3);
    expect(new Set(allSources).size).toBe(4);
    expect(HIGHLIGHTS_EXAMPLE.username).toBe("instagram");
    expect(HIGHLIGHTS_EXAMPLE.covers.map((cover) => cover.title)).toEqual([
      "close friends", "🎤🎶🎸", "what\u2019s new",
    ]);
    expect(HIGHLIGHTS_EXAMPLE.expanded.title).toBe("what\u2019s new");
    for (const source of allSources) {
      expect(source).toMatch(/^\/highlights-viewer-instagram-.+\.jpg$/);
      const file = new URL(`../../../public${source}`, import.meta.url);
      expect(existsSync(file)).toBe(true);
    }
  });

  it("uses one FAQ source for all seven visible and structured answers", () => {
    const schema = buildHighlightsViewerFaqSchema(true);
    const translatedFaq = Array.from({ length: 7 }, (_, index) => ({
      question: en.highlightsViewer.faq[`q${index + 1}` as keyof typeof en.highlightsViewer.faq],
      answer: en.highlightsViewer.faq[`a${index + 1}` as keyof typeof en.highlightsViewer.faq],
    }));
    expect(HIGHLIGHTS_VIEWER_FAQ).toHaveLength(7);
    expect(HIGHLIGHTS_VIEWER_FAQ.map((item) => ({ ...item }))).toEqual(translatedFaq);
    expect(schema.mainEntity).toHaveLength(7);
    expect(schema.mainEntity.map((item: { name: string; acceptedAnswer: { text: string } }) => ({ question: item.name, answer: item.acceptedAnswer.text })))
      .toEqual(HIGHLIGHTS_VIEWER_FAQ.map((item) => ({ ...item })));
  });

  it("keeps seven complete bottom FAQs in every published language", () => {
    for (const messages of [en, de, fr, ptBr]) {
      const faq = messages.highlightsViewer.faq as Record<string, string>;
      expect(Object.keys(faq).sort()).toEqual([
        "a1", "a2", "a3", "a4", "a5", "a6", "a7",
        "q1", "q2", "q3", "q4", "q5", "q6", "q7",
      ]);
      expect(faq.q1.length).toBeGreaterThan(0);
      expect(faq.a7.length).toBeGreaterThan(0);
    }
  });

  it("publishes the five SEO sections in order with 120–180 word English bodies", () => {
    const sections = HIGHLIGHTS_SEO_SECTION_KEYS.map(
      (key) => en.highlightsViewer.seoSections[key],
    );
    expect(sections.map((section) => section.title)).toEqual([
      "How to See the Full Highlights List",
      "Do Highlights Disappear After 48 Hours?",
      "How to View Highlights Without Logging In",
      "What a Highlight Cover Tells You",
      "How to Keep a Reference to a Highlight",
    ]);
    for (const section of sections) {
      const words = section.body.match(/\b[\w’'-]+\b/g) ?? [];
      expect(words.length).toBeGreaterThanOrEqual(120);
      expect(words.length).toBeLessThanOrEqual(180);
    }
  });

  it("keeps the five visible section questions in the FAQPage data", () => {
    const sections = HIGHLIGHTS_SEO_SECTION_KEYS.map(
      (key) => en.highlightsViewer.seoSections[key],
    );
    const items = [
      ...HIGHLIGHTS_VIEWER_FAQ,
      ...sections.map(({ question, answer }) => ({ question, answer })),
    ];
    const schema = buildHighlightsFaqSchema(items);
    expect(schema.mainEntity).toHaveLength(12);
    expect(schema.mainEntity.slice(-5).map((item) => ({
      question: item.name,
      answer: item.acceptedAnswer.text,
    }))).toEqual(sections.map(({ question, answer }) => ({ question, answer })));

    const pageSource = readFileSync(new URL("./page.tsx", import.meta.url), "utf8");
    expect(pageSource).toContain("Q: {section.question}");
    expect(pageSource).toContain("A: {section.answer}");
    expect(pageSource.match(/<JsonLd data={faqSchema} \/>/g)).toHaveLength(1);
  });

  it("publishes the required WebApplication schema", () => {
    const schema = buildHighlightsViewerWebApplicationSchema(true);
    expect(schema).toMatchObject({
      name: "ScanInsta Highlights Viewer",
      url: "https://scaninsta.com/highlights-viewer",
      applicationCategory: "UtilitiesApplication",
      offers: { lowPrice: "0", highPrice: "79", offerCount: "4", priceCurrency: "USD" },
    });
  });

  it("keeps the seven factual FAQs and adjusts offers when free tier is disabled", () => {
    const faq = buildHighlightsViewerFaqSchema(false);
    expect(faq.mainEntity).toHaveLength(7);
    expect(faq.mainEntity.map((item: { name: string }) => item.name))
      .toEqual(HIGHLIGHTS_VIEWER_FAQ.map((item) => item.question));

    const webApp = buildHighlightsViewerWebApplicationSchema(false);
    expect(webApp.offers.lowPrice).toBe("9");
    expect(webApp.offers.offerCount).toBe("3");
  });

  it("keeps the Pricing link without the bottom Try Once button", () => {
    const source = readFileSync(new URL("./page.tsx", import.meta.url), "utf8");
    expect(source).not.toContain("TryOnceLink");
    expect(source).toContain('localizedPath(locale, "/pricing")');
  });

  it("links the InstaPV alternative page inside the how-highlights-work section", () => {
    const source = readFileSync(new URL("./page.tsx", import.meta.url), "utf8");
    expect(source).toContain('localizedPath(locale, "/instapv-alternative")');
    expect(source).toContain('t("instapvLink")');
    expect(source).toContain('t("instapvBefore")');
    expect(source).toContain('t("instapvAfter")');
  });
});
