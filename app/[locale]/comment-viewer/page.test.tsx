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
  it("publishes localized self-canonical metadata in every supported language", async () => {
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

  it("uses the required English title and description", async () => {
    const metadata = await generateMetadata({ params: Promise.resolve({ locale: "en" }) });
    expect(metadata.title).toBe("Instagram Comment Viewer — View Public Comments Online | ScanInsta");
    expect(metadata.description).toBe("View comments on public Instagram posts and Reels online. Browse available comments, authors and replies without signing in to Instagram.");
  });
});
