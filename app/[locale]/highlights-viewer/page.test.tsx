import { existsSync } from "node:fs";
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
  HIGHLIGHTS_VIEWER_DESCRIPTION,
  HIGHLIGHTS_VIEWER_FAQ,
  HIGHLIGHTS_VIEWER_TITLE,
  buildHighlightsViewerFaqSchema,
  buildHighlightsViewerWebApplicationSchema,
} from "@/lib/highlights/content";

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

  it("uses one FAQ source for all eight visible and structured answers", () => {
    const schema = buildHighlightsViewerFaqSchema(true);
    expect(HIGHLIGHTS_VIEWER_FAQ).toHaveLength(8);
    expect(schema.mainEntity).toHaveLength(8);
    expect(schema.mainEntity.map((item: { name: string; acceptedAnswer: { text: string } }) => ({ question: item.name, answer: item.acceptedAnswer.text })))
      .toEqual(HIGHLIGHTS_VIEWER_FAQ.map((item) => ({ ...item })));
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

  it("hides free-tier FAQ and adjusts offers when free tier is disabled", () => {
    const faq = buildHighlightsViewerFaqSchema(false);
    expect(faq.mainEntity).toHaveLength(7);
    expect(faq.mainEntity.every((item: { name: string }) => item.name !== "Is ScanInsta free?")).toBe(true);

    const webApp = buildHighlightsViewerWebApplicationSchema(false);
    expect(webApp.offers.lowPrice).toBe("9");
    expect(webApp.offers.offerCount).toBe("3");
  });
});
