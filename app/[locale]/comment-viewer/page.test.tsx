import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

vi.mock("next-intl/server", async () => {
  const { getT } = await import("@/tests/intl-helpers");
  return {
    getTranslations: (ns: string) => Promise.resolve(getT(ns)),
    getLocale: () => Promise.resolve("en"),
  };
});

import { generateMetadata } from "./page";

describe("comment viewer page", () => {
  it("publishes localized self-canonical metadata in every completed language", async () => {
    for (const [locale, canonical] of [
      ["en", "https://scaninsta.com/comment-viewer"],
      ["de", "https://scaninsta.com/de/comment-viewer"],
      ["fr", "https://scaninsta.com/fr/comment-viewer"],
      ["pt-br", "https://scaninsta.com/pt-br/comment-viewer"],
    ]) {
      const metadata = await generateMetadata({ params: Promise.resolve({ locale }) });
      expect(metadata.alternates).toMatchObject({ canonical });
      expect(metadata.robots).toEqual({ index: true, follow: true });
      expect(metadata.openGraph).toMatchObject({ url: canonical });
    }
  });

  it("keeps the untranslated Spanish page self-canonical and noindex", async () => {
    const metadata = await generateMetadata({ params: Promise.resolve({ locale: "es" }) });
    expect(metadata.title).toBe("Instagram Comment Viewer — View Public Comments Online | ScanInsta");
    expect(metadata.description).toBe("View comments on public Instagram posts and Reels. One free first-page comment lookup daily after signing in. No Instagram login required.");
    expect(metadata.alternates).toMatchObject({ canonical: "https://scaninsta.com/es/comment-viewer" });
    expect(metadata.robots).toEqual({ index: false, follow: true });
  });

  it("uses the required English title and description", async () => {
    const metadata = await generateMetadata({ params: Promise.resolve({ locale: "en" }) });
    expect(metadata.title).toBe("Instagram Comment Viewer — View Public Comments Online | ScanInsta");
    expect(metadata.description).toBe("View comments on public Instagram posts and Reels. One free first-page comment lookup daily after signing in. No Instagram login required.");
  });

  it("keeps all four locales aligned with the bounded signed-in daily preview", () => {
    for (const locale of ["en", "de", "fr", "pt-br"]) {
      const messages = JSON.parse(readFileSync(
        new URL(`../../../messages/${locale}.json`, import.meta.url),
        "utf8",
      )) as {
        commentViewer: {
          faq: Record<string, string>;
          tool: { billingFree: string; billingCredits: string };
          [key: string]: unknown;
        };
      };
      const content = JSON.stringify(messages.commentViewer);
      expect(content).toMatch(/UTC/);
      expect(content).toMatch(/5/);
      expect(Object.keys(messages.commentViewer.faq).filter((key) => key.startsWith("q"))).toHaveLength(4);
      expect(messages.commentViewer.tool.billingFree).toBeTruthy();
      expect(messages.commentViewer.tool.billingCredits).toBeTruthy();
      expect(messages.commentViewer.faq.a3).toBeTruthy();
      expect(messages.commentViewer.faq.a3).toMatch(/three|drei|trois|três/i);
      expect(messages.commentViewer.faq.a3).toMatch(/reply|antwort|réponse|resposta/i);
      expect(content).not.toMatch(/unlimited free|all comments|24-hour free/i);
    }
  });
});
