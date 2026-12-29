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
import sitemap from "../../sitemap";
import {
  STORY_VIEWER_FAQ,
  STORY_VIEWER_URL,
  buildStoryViewerFaqSchema,
  buildStoryViewerWebApplicationSchema,
} from "@/lib/stories/content";
import en from "@/messages/en.json";
import de from "@/messages/de.json";
import fr from "@/messages/fr.json";
import ptBr from "@/messages/pt-br.json";
import es from "@/messages/es.json";

describe("Anonymous Story Viewer page", () => {
  it("renders the page with the required title and description", async () => {
    const metadata = await generateMetadata({ params: Promise.resolve({ locale: "en" }) });
    const title = "Anonymous Instagram Story Viewer — Watch Without Login";
    const description = "Instagram anonymous story viewer: view public Stories online without an Instagram login. One free Story lookup per day after signing in to ScanInsta.";
    expect(metadata.title).toBe(title);
    expect(metadata.description).toBe(description);
    expect(metadata.openGraph).toMatchObject({ title, description });
    expect(metadata.twitter).toMatchObject({ title, description });
    expect(en.anonymousStoryViewer.h1).toBe("Anonymous Instagram Story Viewer");
    expect(en.anonymousStoryViewer.subtitle).toMatch(/^Instagram story viewer: enter a public username/);
    expect(en.anonymousStoryViewer.description.length).toBeLessThanOrEqual(160);
    expect(en.anonymousStoryViewer.description.toLowerCase()).toContain("instagram anonymous story viewer");
  });

  it("uses the page-specific social sharing image", async () => {
    const metadata = await generateMetadata({ params: Promise.resolve({ locale: "en" }) });
    expect(metadata.openGraph).toMatchObject({
      images: [{
        url: "https://scaninsta.com/og/anonymous-story-viewer.jpg",
        width: 1200,
        height: 630,
        alt: "Instagram Anonymous Story Viewer",
      }],
    });
    expect(metadata.twitter).toMatchObject({
      images: [{
        url: "https://scaninsta.com/og/anonymous-story-viewer.jpg",
        alt: "Instagram Anonymous Story Viewer",
      }],
    });
  });

  it("keeps localized Story metadata aligned with the updated focus", () => {
    expect(de.anonymousStoryViewer.h1).toBe("Instagram-Storys anonym ansehen");
    expect(de.anonymousStoryViewer.title).toContain(de.anonymousStoryViewer.h1);
    expect(fr.anonymousStoryViewer.h1).toBe("Voir les stories Instagram anonymement");
    expect(ptBr.anonymousStoryViewer.h1).toBe("Ver Stories do Instagram Anonimamente");
    for (const messages of [de, fr, ptBr]) {
      expect(messages.anonymousStoryViewer.description.length).toBeLessThanOrEqual(160);
    }
    for (const messages of [fr, ptBr]) {
      expect(messages.anonymousStoryViewer.description).toContain("Instagram Anonymous Story Viewer");
    }
  });

  it("uses two English paragraphs to explain anonymous public Story lookups", () => {
    const story = en.anonymousStoryViewer;
    expect(Object.keys(story).filter((key) => /^howAnonymous\d+$/.test(key))).toEqual([
      "howAnonymous1", "howAnonymous2",
    ]);
    expect(story.howAnonymous1).toContain("An anonymous Instagram story viewer");
    expect(story.howAnonymous1).toContain("the lookup is not tied to your Instagram account");
    expect(story.howAnonymous2).toBe("Only publicly available Stories can be returned. Private-account Stories, expired Stories, Close Friends Stories and viewer lists stay unavailable.");
  });

  it("describes the same public lookup in both comparison cards", () => {
    const story = en.anonymousStoryViewer;
    expect(story.intentComparisonHeading).toBe("Anonymous Story Viewer vs Story Viewer");
    expect(story.intent1Title).toBe("Story Viewer (ScanInsta)");
    expect(story.intent1Desc).toBe("Enter a public username and view the currently available public Stories in your browser.");
    expect(story.intent2Title).toBe("Anonymous Story Viewer");
    expect(story.intent2Desc).toContain("ScanInsta's story viewer is the anonymous version.");
  });

  it("provides complete Spanish metadata, body copy, tool labels, and FAQs", () => {
    const story = es.anonymousStoryViewer;
    expect(story.title).toBe("Ver historias de Instagram anónimo — Visor sin cuenta");
    expect(story.title.length).toBeLessThanOrEqual(60);
    expect(story.description.length).toBeLessThanOrEqual(160);
    expect(story.h1).toBe("Ver historias de Instagram anónimo");
    expect(story.subtitle).not.toContain("Watch Instagram Stories Anonymously");
    expect(story.tool.placeholder).toBe("Introduce un nombre de usuario público");
    expect(story.tool.buttonReady).toBe("Ver historias");
    expect(Object.keys(story.faq).filter((key) => /^q[1-8]$/.test(key))).toHaveLength(8);
    expect(Object.keys(story.faq).filter((key) => /^a[1-8]$/.test(key))).toHaveLength(8);
  });

  it("self-references the canonical URL and is indexable after P0", async () => {
    const metadata = await generateMetadata({ params: Promise.resolve({ locale: "en" }) });
    expect(metadata.alternates).toMatchObject({ canonical: "https://scaninsta.com/anonymous-story-viewer" });
    expect(metadata.alternates?.canonical).toBe("https://scaninsta.com/anonymous-story-viewer");
    expect(metadata.robots).toEqual({ index: true, follow: true });
  });

  it("uses one FAQ source for all eight visible and structured answers", () => {
    const faqSchema = buildStoryViewerFaqSchema(true);
    expect(STORY_VIEWER_FAQ).toHaveLength(8);
    expect(faqSchema.mainEntity).toHaveLength(8);
    for (const item of STORY_VIEWER_FAQ) {
      expect(faqSchema.mainEntity.some((entry: { name: string }) => entry.name === item.question)).toBe(true);
    }
  });

  it("publishes parseable WebApplication, FAQPage, and BreadcrumbList JSON-LD", () => {
    const webApp = buildStoryViewerWebApplicationSchema(true);
    expect(webApp.name).toBe("ScanInsta Anonymous Story Viewer");
    expect(webApp.url).toBe(STORY_VIEWER_URL);
    expect(webApp.offers).toEqual({
      "@type": "AggregateOffer", lowPrice: "0", highPrice: "79", offerCount: "4", priceCurrency: "USD",
    });

    const faq = buildStoryViewerFaqSchema(true);
    expect(faq.mainEntity).toHaveLength(8);
  });

  it("hides free-tier FAQ and adjusts offers when free tier is disabled", () => {
    const faq = buildStoryViewerFaqSchema(false);
    expect(faq.mainEntity).toHaveLength(7);
    expect(faq.mainEntity.every((item: { name: string }) => item.name !== "Is ScanInsta free?")).toBe(true);

    const webApp = buildStoryViewerWebApplicationSchema(false);
    expect(webApp.offers.lowPrice).toBe("9");
    expect(webApp.offers.offerCount).toBe("3");
  });

  it("is linked from shared navigation, the Footer, Highlights Viewer, and sitemap", async () => {
    const header = readFileSync(new URL("../../../components/Header.tsx", import.meta.url), "utf8");
    const footer = readFileSync(new URL("../../../components/Footer.tsx", import.meta.url), "utf8");
    const homepage = readFileSync(new URL("../page.tsx", import.meta.url), "utf8");
    const highlights = readFileSync(new URL("../highlights-viewer/page.tsx", import.meta.url), "utf8");
    const toolNavigation = readFileSync(
      new URL("../../../components/ToolNavigation.tsx", import.meta.url),
      "utf8",
    );
    for (const source of [header, footer, highlights, toolNavigation]) {
      expect(source).toContain("anonymous-story-viewer");
    }
    expect(homepage).toContain("ToolNavigation");
    const paths = (await sitemap()).map((entry) => new URL(entry.url).pathname);
    expect(paths).toContain("/anonymous-story-viewer");
  });

  it("renders the enabled Story tool source", () => {
    const tool = readFileSync(new URL("../../../components/AnonymousStoryViewerTool.tsx", import.meta.url), "utf8");
    expect(tool).toContain('fetch("/api/stories"');
    expect(tool).toContain("TURNSTILE_ANONYMOUS_STORY_ACTION");
    expect(tool).toContain("previousAriaLabel");
    expect(tool).toContain("nextAriaLabel");
  });

  it("keeps the localized Highlights Viewer link in related tools, not in the limitations list", () => {
    const source = readFileSync(new URL("./page.tsx", import.meta.url), "utf8");
    expect(source).toContain('localizedPath(locale, "/highlights-viewer")');
    expect(source).not.toContain('t("cannotSeeLink")');
  });

  it("links the InstaPV alternative page from the free-to-start section", () => {
    const source = readFileSync(new URL("./page.tsx", import.meta.url), "utf8");
    expect(source).toContain('localizedPath(locale, "/instapv-alternative")');
    expect(source).toContain('t("instapvLink")');
    expect(source).toContain('t("instapvBefore")');
    expect(source).toContain('t("instapvAfter")');
  });

  it("keeps the Pricing link without the bottom Try Once button", () => {
    const source = readFileSync(new URL("./page.tsx", import.meta.url), "utf8");
    expect(source).not.toContain("TryOnceLink");
    expect(source).toContain('localizedPath(locale, "/pricing")');
  });
});
