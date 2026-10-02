import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import PostViewerPage, { metadata } from "./page";
import { POST_VIEWER_DESCRIPTION, POST_VIEWER_FAQ, POST_VIEWER_TITLE } from "@/lib/post/content";

describe("post viewer page", () => {
  it("has self-referencing indexable metadata", () => {
    expect(metadata.title).toBe(POST_VIEWER_TITLE);
    expect(metadata.description).toBe(POST_VIEWER_DESCRIPTION);
    expect(metadata.alternates).toEqual({ canonical: "https://scaninsta.com/post-viewer" });
    expect(metadata.robots).toEqual({ index: true, follow: true });
    expect(metadata.openGraph).toMatchObject({ title: POST_VIEWER_TITLE, description: POST_VIEWER_DESCRIPTION, url: "https://scaninsta.com/post-viewer" });
    expect(metadata.twitter).toMatchObject({ title: POST_VIEWER_TITLE, description: POST_VIEWER_DESCRIPTION });
  });

  it("server-renders the H1 and all 13 modules", () => {
    const html = renderToStaticMarkup(<PostViewerPage />);
    expect(html).toContain("<h1");
    expect(html).toContain("Instagram Post Viewer</h1>");
    expect(html.match(/data-section=/g)).toHaveLength(13);
    for (const section of ["hero-tool", "trust-bar", "example-output", "how-it-works", "feature-cards", "visible-fields", "reels-likes-comments", "use-cases", "viewer-comparison", "app-comparison", "pricing", "faq", "bottom-cta"]) {
      expect(html).toContain(`data-section="${section}"`);
    }
  });

  it("uses crawlable internal links without prohibited paid CTAs", () => {
    const html = renderToStaticMarkup(<PostViewerPage />);
    expect(html.match(/href="\/"/g)?.length).toBeGreaterThanOrEqual(3);
    expect(html).toContain('href="/pricing"');
    expect(html).toContain('href="/guides"');
    expect(html).toContain("See pricing →");
    expect(html).not.toMatch(/>\s*(Subscribe|Buy|Upgrade)\s*</i);
  });

  it("keeps all eight visible FAQ answers identical to FAQPage JSON-LD", () => {
    const html = renderToStaticMarkup(<PostViewerPage />);
    expect(POST_VIEWER_FAQ).toHaveLength(8);
    const schemas = [...html.matchAll(/<script type="application\/ld\+json">(.+?)<\/script>/g)].map((match) => JSON.parse(match[1]));
    expect(schemas).toHaveLength(2);
    const faq = schemas.find((schema: { "@type": string }) => schema["@type"] === "FAQPage");
    POST_VIEWER_FAQ.forEach((item, index) => {
      expect(html).toContain(item.question);
      expect(html).toContain(item.answer.replaceAll("'", "&#x27;"));
      expect(faq.mainEntity[index].name).toBe(item.question);
      expect(faq.mainEntity[index].acceptedAnswer.text).toBe(item.answer);
    });
  });

  it("publishes the required WebApplication offer", () => {
    const html = renderToStaticMarkup(<PostViewerPage />);
    const schemas = [...html.matchAll(/<script type="application\/ld\+json">(.+?)<\/script>/g)].map((match) => JSON.parse(match[1]));
    expect(schemas.find((schema: { "@type": string }) => schema["@type"] === "WebApplication").offers).toEqual({
      "@type": "AggregateOffer", lowPrice: "0", highPrice: "79", offerCount: "4", priceCurrency: "USD",
    });
  });
});
