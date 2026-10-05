import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import AnonymousStoryViewerPage, { metadata } from "./page";
import sitemap from "../sitemap";
import {
  STORY_VIEWER_DESCRIPTION,
  STORY_VIEWER_FAQ,
  STORY_VIEWER_H1,
  STORY_VIEWER_TITLE,
  STORY_VIEWER_URL,
  STORY_VIEWER_WEB_APPLICATION_SCHEMA,
  buildStoryViewerFaqSchema,
} from "@/lib/stories/content";

function renderPage() {
  return renderToStaticMarkup(<AnonymousStoryViewerPage />);
}

function visibleHtml(html: string) {
  return html.replace(/<script[\s\S]*?<\/script>/g, "");
}

describe("Anonymous Story Viewer page", () => {
  it("renders the page with the required title and description", () => {
    expect(metadata.title).toBe(STORY_VIEWER_TITLE);
    expect(metadata.title).toBe("Watch Instagram Stories Anonymously — Anonymous Story Viewer");
    expect(metadata.description).toBe(STORY_VIEWER_DESCRIPTION);
  });

  it("self-references the canonical URL and is indexable after P0", () => {
    expect(metadata.alternates).toEqual({ canonical: STORY_VIEWER_URL });
    expect(metadata.alternates?.canonical).toBe("https://scaninsta.com/anonymous-story-viewer");
    expect(metadata.robots).toEqual({ index: true, follow: true });
  });

  it("renders the required H1 and subtitle", () => {
    const html = renderPage();
    expect(html).toContain(`<h1`);
    expect(html).toContain(`${STORY_VIEWER_H1}</h1>`);
    expect(html).toContain("Enter a public username and view current stories in your browser");
  });

  it("renders the thirteen modules in the specified order", () => {
    const html = renderPage();
    const modules = [...html.matchAll(/data-section="([^"]+)"/g)].map((match) => match[1]);
    expect(modules).toEqual([
      "hero-tool",
      "example-output",
      "how-it-works",
      "what-you-can-see",
      "how-anonymous-works",
      "cannot-see",
      "related-tools",
      "use-cases",
      "intent-comparison",
      "app-comparison",
      "free-to-start",
      "faq",
      "bottom-cta",
    ]);
  });

  it("renders the enabled Story tool and real captured example", () => {
    const html = renderPage();
    expect(html).toContain('id="story-username"');
    expect(html).toContain('placeholder="Enter a public username"');
    expect(html).toContain(">View Stories</button>");
    expect(html).toContain("Works with currently active Stories from public accounts only.");
    expect(html).toContain("anonymous-story-viewer-example.jpg");
    expect(html).toContain("Captured example");

    const tool = readFileSync(new URL("../../components/AnonymousStoryViewerTool.tsx", import.meta.url), "utf8");
    expect(tool).toContain('fetch("/api/stories"');
    expect(tool).toContain("TURNSTILE_ANONYMOUS_STORY_ACTION");
    expect(tool).toContain("Previous Story");
    expect(tool).toContain("Next Story");
  });

  it("shows the three trust bar items", () => {
    const html = renderPage();
    for (const item of ["No login needed", "No password", "Nothing to install"]) {
      expect(html).toContain(item);
    }
  });

  it("uses one FAQ source for all eight visible and structured answers", () => {
    const html = renderPage();
    const faqSchema = buildStoryViewerFaqSchema();
    expect(STORY_VIEWER_FAQ).toHaveLength(8);
    expect(faqSchema.mainEntity).toHaveLength(8);
    for (const item of STORY_VIEWER_FAQ) {
      expect(html).toContain(item.question.replaceAll("'", "&#x27;"));
      expect(html).toContain(item.answer.replaceAll("'", "&#x27;"));
    }
  });

  it("publishes parseable WebApplication, FAQPage, and BreadcrumbList JSON-LD", () => {
    const html = renderPage();
    const schemas = [...html.matchAll(/<script type="application\/ld\+json">(.+?)<\/script>/g)].map((match) => JSON.parse(match[1]));
    const types = schemas.map((schema) => schema["@type"]);
    expect(types).toContain("WebApplication");
    expect(types).toContain("FAQPage");
    expect(types).toContain("BreadcrumbList");

    const app = schemas.find((schema) => schema["@type"] === "WebApplication");
    expect(app).toMatchObject(STORY_VIEWER_WEB_APPLICATION_SCHEMA);
    expect(app.name).toBe("ScanInsta Anonymous Story Viewer");
    expect(app.url).toBe(STORY_VIEWER_URL);

    const faq = schemas.find((schema) => schema["@type"] === "FAQPage");
    expect(faq.mainEntity).toEqual(buildStoryViewerFaqSchema().mainEntity);

    const breadcrumb = schemas.find((schema) => schema["@type"] === "BreadcrumbList");
    expect(breadcrumb.itemListElement).toEqual([
      { "@type": "ListItem", position: 1, name: "Home", item: "https://scaninsta.com/" },
      { "@type": "ListItem", position: 2, name: "Anonymous Story Viewer", item: STORY_VIEWER_URL },
    ]);
  });

  it("keeps the Highlights, Post, and Profile internal links working", () => {
    const html = renderPage();
    expect(html).toContain('href="/highlights-viewer"');
    expect(html).toContain('href="/post-viewer"');
    expect(html).toContain('href="/"');
    expect(html).toContain('href="/pricing"');
  });

  it("does not link to a /story-viewer route", () => {
    const html = renderPage();
    expect(html).not.toContain('href="/story-viewer"');
    expect(html).not.toMatch(/href="[^"]*\/story-viewer[^"]*"/);
  });

  it("avoids download features and absolute or private-account promises", () => {
    const visible = visibleHtml(renderPage());
    expect(visible).not.toMatch(/Download Story|Save Story|Export Story/i);
    expect(visible).not.toMatch(/\sdownload(?:=|\s|>)/i);
    expect(visible).not.toMatch(/view private/i);
    expect(visible).not.toMatch(/never know|100% invisible|undetectable|no trace|completely anonymous/i);
  });

  it("keeps internal implementation wording off the page", () => {
    const visible = visibleHtml(renderPage());
    expect(visible).not.toMatch(/SocialCrawl|provider|endpoint|API cost|Redis|upstream/i);
  });

  it("is linked from the Header, Footer, Homepage, Highlights Viewer, and sitemap", () => {
    const header = readFileSync(new URL("../../components/Header.tsx", import.meta.url), "utf8");
    const footer = readFileSync(new URL("../../components/Footer.tsx", import.meta.url), "utf8");
    const homepage = readFileSync(new URL("../page.tsx", import.meta.url), "utf8");
    const highlights = readFileSync(new URL("../highlights-viewer/page.tsx", import.meta.url), "utf8");
    for (const source of [header, footer, homepage, highlights]) {
      expect(source).toContain("anonymous-story-viewer");
    }
    const paths = sitemap().map((entry) => new URL(entry.url).pathname);
    expect(paths).toContain("/anonymous-story-viewer");
  });

  it("uses flex gap layout so adjacent inline elements cannot stick on mobile", () => {
    const html = renderPage();
    expect(html).toContain("sm:flex sm:gap-3");
    expect(html).toContain("flex flex-wrap items-center justify-center gap-4");
    expect(html).toContain("gap-x-5 gap-y-2");
    expect(html).toContain("inline-flex");
  });

  it("publishes the verified fields and omits expiry claims and broken Story routes", () => {
    const visible = visibleHtml(renderPage());
    expect(visible).toContain("Posted time");
    expect(visible).toContain("images and videos");
    expect(visible).not.toMatch(/expires in|remaining \d|expires at/i);
    expect(visible).not.toContain('href="/story-viewer"');
  });

  it("describes the separate free Story lookup and paid active result charge", () => {
    const visible = visibleHtml(renderPage());
    expect(visible).toContain("1 free Story lookup per day");
    expect(visible).toContain("active Stories use 5 credits");
    expect(visible).toContain("paid accounts are not charged");
  });
});
