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

  it("self-references the canonical URL and stays out of indexes until P0 passes", () => {
    expect(metadata.alternates).toEqual({ canonical: STORY_VIEWER_URL });
    expect(metadata.alternates?.canonical).toBe("https://scaninsta.com/anonymous-story-viewer");
    expect(metadata.robots).toEqual({ index: false, follow: false });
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

  it("keeps the tool as a UI-only skeleton that cannot issue a request", () => {
    const html = renderPage();
    expect(html).toContain('id="story-username"');
    expect(html).toContain('placeholder="Enter a username"');
    expect(html).toContain(">View Stories</button>");
    expect(html).toMatch(/<button[^>]*disabled[^>]*>\s*View Stories/);
    expect(html).toContain("Story lookup is currently being verified.");
    expect(html).toContain("Example output will be added after live Story data is verified.");

    const sources = [
      readFileSync(new URL("./page.tsx", import.meta.url), "utf8"),
      readFileSync(new URL("../../components/AnonymousStoryViewerTool.tsx", import.meta.url), "utf8"),
      readFileSync(new URL("../../lib/stories/content.ts", import.meta.url), "utf8"),
    ];
    for (const source of sources) {
      expect(source).not.toMatch(/\bfetch\s*\(/);
      expect(source).not.toMatch(/\/api\//);
      expect(source).not.toMatch(/Turnstile/i);
    }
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
    expect(visible).not.toMatch(/download|export/i);
    expect(visible).not.toMatch(/view private/i);
    expect(visible).not.toMatch(/never know|100%|invisible|undetectable|no trace|completely anonymous/i);
  });

  it("keeps internal implementation wording off the page", () => {
    const visible = visibleHtml(renderPage());
    expect(visible).not.toMatch(/SocialCrawl|provider|endpoint|credits?|API cost|Redis|quota/i);
  });

  it("stays out of the Header, Footer, Homepage, and sitemap until P0 passes", () => {
    const header = readFileSync(new URL("../../components/Header.tsx", import.meta.url), "utf8");
    const footer = readFileSync(new URL("../../components/Footer.tsx", import.meta.url), "utf8");
    const homepage = readFileSync(new URL("../page.tsx", import.meta.url), "utf8");
    for (const source of [header, footer, homepage]) {
      expect(source).not.toContain("anonymous-story-viewer");
      expect(source).not.toContain("Anonymous Story Viewer");
    }
    const paths = sitemap().map((entry) => new URL(entry.url).pathname);
    expect(paths).not.toContain("/anonymous-story-viewer");
  });

  it("uses flex gap layout so adjacent inline elements cannot stick on mobile", () => {
    const html = renderPage();
    expect(html).toContain("sm:flex sm:gap-3");
    expect(html).toContain("flex flex-wrap items-center justify-center gap-4");
    expect(html).toContain("gap-x-5 gap-y-2");
    expect(html).toContain("inline-flex");
  });
});
