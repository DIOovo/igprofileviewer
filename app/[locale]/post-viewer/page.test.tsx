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

  it("links the comments section and FAQ to each locale's Comment Viewer", () => {
    const source = readFileSync(new URL("./page.tsx", import.meta.url), "utf8");
    expect(source).toContain('localizedPath(locale, "/comment-viewer")');
    expect(source).toContain('item.key === "q8"');

    expect(localizedPath("en", "/comment-viewer")).toBe("/comment-viewer");
    expect(localizedPath("de", "/comment-viewer")).toBe("/de/comment-viewer");
    expect(localizedPath("fr", "/comment-viewer")).toBe("/fr/comment-viewer");
    expect(localizedPath("pt-br", "/comment-viewer")).toBe("/pt-br/comment-viewer");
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
