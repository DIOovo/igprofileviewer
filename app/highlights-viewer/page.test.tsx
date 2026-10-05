import { existsSync, readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/HighlightsViewerTool", () => ({
  default: () => <div>Highlights lookup form</div>,
}));

import HighlightsViewerPage, { metadata } from "./page";
import {
  HIGHLIGHTS_EXAMPLE,
  HIGHLIGHTS_VIEWER_DESCRIPTION,
  HIGHLIGHTS_VIEWER_FAQ,
  HIGHLIGHTS_VIEWER_TITLE,
  HIGHLIGHTS_VIEWER_WEB_APPLICATION_SCHEMA,
} from "@/lib/highlights/content";

describe("Highlights Viewer page", () => {
  it("publishes the required metadata, canonical, robots, and H1", () => {
    expect(metadata.title).toBe(HIGHLIGHTS_VIEWER_TITLE);
    expect(metadata.description).toBe(HIGHLIGHTS_VIEWER_DESCRIPTION);
    expect(metadata.alternates).toEqual({ canonical: "https://scaninsta.com/highlights-viewer" });
    expect(metadata.robots).toEqual({ index: true, follow: true });
    expect(metadata.openGraph).toMatchObject({ title: HIGHLIGHTS_VIEWER_TITLE, description: HIGHLIGHTS_VIEWER_DESCRIPTION, url: "https://scaninsta.com/highlights-viewer" });
    expect(metadata.twitter).toMatchObject({ title: HIGHLIGHTS_VIEWER_TITLE, description: HIGHLIGHTS_VIEWER_DESCRIPTION });
    expect(renderToStaticMarkup(<HighlightsViewerPage />)).toContain("<h1");
    expect(renderToStaticMarkup(<HighlightsViewerPage />)).toContain("Instagram Highlights Viewer</h1>");
  });

  it("renders the fourteen modules in the specified order", () => {
    const html = renderToStaticMarkup(<HighlightsViewerPage />);
    const modules = [...html.matchAll(/data-section="([^"]+)"/g)].map((match) => match[1]);
    expect(modules).toEqual([
      "hero-tool", "trust-bar", "example-output", "how-it-works", "feature-cards",
      "visible-fields", "how-highlights-work", "related-lookups", "use-cases",
      "viewer-comparison", "app-comparison", "pricing", "faq", "bottom-cta",
    ]);
  });

  it("uses four distinct local static images for the verified example", () => {
    const coverSources = HIGHLIGHTS_EXAMPLE.covers.map((cover) => cover.src);
    const allSources = [...coverSources, HIGHLIGHTS_EXAMPLE.expanded.src];
    expect(new Set(coverSources).size).toBe(3);
    expect(new Set(allSources).size).toBe(4);
    expect(HIGHLIGHTS_EXAMPLE.username).toBe("instagram");
    expect(HIGHLIGHTS_EXAMPLE.covers.map((cover) => cover.title)).toEqual([
      "close friends", "🎤🎶🎸", "what’s new",
    ]);
    expect(HIGHLIGHTS_EXAMPLE.expanded.title).toBe("what’s new");
    const snapshots = allSources.map((source) => {
      expect(source).toMatch(/^\/highlights-viewer-instagram-.+\.jpg$/);
      const file = new URL(`../../public${source}`, import.meta.url);
      expect(existsSync(file)).toBe(true);
      return readFileSync(file).toString("base64");
    });
    expect(new Set(snapshots).size).toBe(4);
    const html = renderToStaticMarkup(<HighlightsViewerPage />);
    expect(html).not.toContain("post-viewer-nasa-example.jpg");
  });

  it("keeps the list and detail lookup rules explicit", () => {
    const html = renderToStaticMarkup(<HighlightsViewerPage />);
    expect(html).toContain("Viewing an account&#x27;s highlights list uses one lookup.");
    expect(html).toContain("Opening a highlight to see the media inside uses another lookup.");
  });

  it("uses one FAQ source for all eight visible and structured answers", () => {
    const html = renderToStaticMarkup(<HighlightsViewerPage />);
    const schemas = [...html.matchAll(/<script type="application\/ld\+json">(.+?)<\/script>/g)]
      .map((match) => JSON.parse(match[1]));
    const faq = schemas.find((schema) => schema["@type"] === "FAQPage");
    expect(HIGHLIGHTS_VIEWER_FAQ).toHaveLength(8);
    expect(faq.mainEntity).toHaveLength(8);
    expect(faq.mainEntity.map((item: { name: string; acceptedAnswer: { text: string } }) => ({ question: item.name, answer: item.acceptedAnswer.text })))
      .toEqual(HIGHLIGHTS_VIEWER_FAQ.map((item) => ({ ...item })));
    for (const item of HIGHLIGHTS_VIEWER_FAQ) {
      expect(html).toContain(item.question.replaceAll("'", "&#x27;"));
      expect(html).toContain(item.answer.replaceAll("'", "&#x27;"));
    }
  });

  it("publishes the required WebApplication schema", () => {
    expect(HIGHLIGHTS_VIEWER_WEB_APPLICATION_SCHEMA).toMatchObject({
      name: "ScanInsta Highlights Viewer",
      url: "https://scaninsta.com/highlights-viewer",
      applicationCategory: "UtilitiesApplication",
      offers: { lowPrice: "0", highPrice: "79", offerCount: "4", priceCurrency: "USD" },
    });
  });

  it("contains required internal links and no internal implementation wording", () => {
    const html = renderToStaticMarkup(<HighlightsViewerPage />);
    expect(html).toContain('href="/"');
    expect(html).toContain('href="/post-viewer"');
    expect(html).toContain('href="/pricing"');
    expect(html).toContain('href="/guides"');
    const visible = html.replace(/<script[\s\S]*?<\/script>/g, "");
    expect(visible).not.toMatch(/SocialCrawl|endpoint|provider cost|one-credit request|API cost/i);
    expect(visible).not.toMatch(/\bunlimited\b|\breal-time\b|completely anonymous|100% anonymous|view private|\bhack\b|\bbypass\b|\bexport\b/i);
    expect((visible.match(/download/gi) ?? [])).toHaveLength(2);
  });
});
