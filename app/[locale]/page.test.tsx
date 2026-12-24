import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Locale } from "@/i18n/config";

vi.mock("next-intl/server", async () => {
  const { getT } = await import("@/tests/intl-helpers");
  return {
    getTranslations: (ns: string) => Promise.resolve(getT(ns)),
    getLocale: () => Promise.resolve(mocks.locale),
  };
});

vi.mock("next-intl", async () => {
  const { getT } = await import("@/tests/intl-helpers");
  return {
    useTranslations: (ns: string) => getT(ns),
    useLocale: () => mocks.locale,
  };
});

const mocks = vi.hoisted(() => ({
  locale: "en" as Locale,
  isAdEnabled: vi.fn(),
  profileExample: vi.fn(),
}));

vi.mock("@/lib/ads", () => ({ isAdEnabled: mocks.isAdEnabled }));
vi.mock("@/lib/feature-flags", () => ({ isFreeTierEnabled: () => Promise.resolve(true) }));
vi.mock("@/components/ProfileExample", () => ({
  default: mocks.profileExample,
}));

// Mock all async server components to be synchronous
vi.mock("@/components/HowItWorks", () => ({
  default: () => createElement("section", { id: "how-it-works" }, createElement("h2", null, "How it works")),
}));
vi.mock("@/components/FeatureCards", () => ({
  default: () => createElement("section", { id: "features" }, createElement("h2", null, "Features")),
}));
vi.mock("@/components/UseCases", () => ({
  default: () => createElement("section", null, createElement("h2", null, "Use Cases")),
}));
vi.mock("@/components/ComparisonTable", () => ({
  default: () => createElement("section", null, createElement("h2", null, "Comparison")),
}));
vi.mock("@/components/WhyChooseUs", () => ({
  default: () => createElement("section", null, createElement("h2", null, "Why Choose Us")),
}));
vi.mock("@/components/ContentSections", () => ({
  default: () => createElement("section", null,
    createElement("a", { href: "/instapv-alternative" }, "If instapv.com won't load, see what still works"),
    createElement("a", { href: "/guides" }, "Explore Guides"),
  ),
}));
vi.mock("@/components/FAQ", () => ({
  default: () => createElement("section", { id: "faq" }, createElement("h2", null, "FAQ")),
}));
vi.mock("@/components/BottomCTA", () => ({
  default: () => createElement("section", null, createElement("h2", null, "CTA")),
}));
vi.mock("@/components/TrustBar", () => ({
  default: () => createElement("ul", null, createElement("li", null, "Trust")),
}));
vi.mock("@/components/HeroSearch", () => ({
  default: ({ profileLookupEnabled }: { profileLookupEnabled: boolean }) =>
    createElement("div", null,
      createElement("form", null,
        createElement("input", { type: "text", "aria-label": "Enter an Instagram username" }),
        createElement("button", {
          type: "submit",
          disabled: !profileLookupEnabled,
        }, "View Profile"),
      ),
      !profileLookupEnabled
        ? createElement("p", null, "Profile lookup is temporarily unavailable. We're making improvements and will be back soon.")
        : null,
    ),
}));

import HomePage from "./page";
import * as pageModule from "./page";
import AboutPage from "./about/page";
import PrivacyPage from "./privacy/page";
import TermsPage from "./terms/page";
import ContactPage from "./contact/page";

afterEach(() => {
  mocks.locale = "en";
  vi.unstubAllEnvs();
});

async function renderHomePage() {
  const element = await HomePage();
  return renderToStaticMarkup(element as any);
}

describe("home page ISR shell", () => {
  it("uses daily free lookup descriptions and an AggregateOffer in JSON-LD", async () => {
    mocks.isAdEnabled.mockReturnValue(false);
    mocks.profileExample.mockReturnValue(createElement("div", null, "Provider example card"));
    const html = await renderHomePage();
    const match = html.match(/<script type="application\/ld\+json">(.+?)<\/script>/);
    expect(match).toBeTruthy();
    const schemas = JSON.parse(match![1]);
    const organizationSchema = schemas.find((schema: { "@type": string }) => schema["@type"] === "Organization");
    const websiteSchema = schemas.find((schema: { "@type": string }) => schema["@type"] === "WebSite");
    const webApplicationSchema = schemas.find((schema: { "@type": string }) => schema["@type"] === "WebApplication");

    for (const schema of [organizationSchema, websiteSchema, webApplicationSchema]) {
      expect(schema.description).toContain("One free lookup daily after signing in to ScanInsta");
      expect(schema.description).not.toContain("Free to use.");
    }
    expect(webApplicationSchema.offers).toEqual({
      "@type": "AggregateOffer",
      lowPrice: "0",
      highPrice: "79",
      priceCurrency: "USD",
      offerCount: "4",
    });
    expect(JSON.stringify(webApplicationSchema)).not.toContain('"@type":"Offer"');
    expect(JSON.stringify(webApplicationSchema)).not.toContain('"price":"0"');
  });

  it("renders dynamically and renders the example into HTML", async () => {
    mocks.isAdEnabled.mockReturnValue(false);
    mocks.profileExample.mockReturnValue(createElement("div", null, "Provider example card"));

    const html = await renderHomePage();

    expect(pageModule.dynamic).toBe("force-dynamic");
    expect(html).toContain("Sign in to ScanInsta for one free Profile Viewer lookup per UTC day.");
    expect(html).toContain("See what you get");
    expect(html).toContain("Provider example card");
    expect(html).not.toContain("Loading example");
    expect(html.indexOf("See what you get")).toBeLessThan(html.indexOf("How it works"));
    expect(html).not.toContain("Advertisement");
    expect(html).not.toContain('class="mt-10"');
    expect(html).toContain('href="/guides"');
    expect(html).toContain('href="/instapv-alternative"');
    expect(html).toContain('href="/post-viewer"');
    expect(html).toContain('href="/highlights-viewer"');
    expect(html).toMatch(/Exploring saved Stories\? You can <a[^>]+href="\/highlights-viewer"[^>]*>view Instagram Highlights<\/a> by entering a public username\.<\/p>/);
    const relatedTools = html.match(/<section[^>]+aria-labelledby="related-tools-heading"[^>]*>[\s\S]*?<\/section>/)?.[0] ?? "";
    expect(relatedTools).toContain("More ways to view an account");
    expect(relatedTools.match(/<a[^>]+href="\/comment-viewer"[^>]*>view comments on a public post<\/a>/g)).toHaveLength(1);
    const exportHref = "https://igfollowerexporter.com/?utm_source=scaninsta&amp;utm_medium=referral&amp;utm_campaign=tools";
    expect(html.match(/href="https:\/\/igfollowerexporter\.com\//g)).toHaveLength(1);
    expect(relatedTools).toMatch(
      /view comments on a public post<\/a>\.<\/p><p[^>]*>Need the follower list itself\? Use the <a[^>]*>instagram follower export tool<\/a> to export a public account&#x27;s followers as a CSV file\.<\/p>/,
    );
    const exportLink = relatedTools.match(/<a href="https:\/\/igfollowerexporter\.com\/[^>]+>/)?.[0];
    expect(exportLink).toContain(`href="${exportHref}"`);
    expect(exportLink).not.toMatch(/\srel=/);
    expect(relatedTools).not.toContain("<button");
    expect(html).not.toContain('href="/follower-tracker"');
    expect(html).not.toContain('<section class="container-page py-14"></section>');
  });

  it.each(["de", "fr", "pt-br", "es"] as const)(
    "links only to published tool pages in the localized homepage body: %s",
    async (locale) => {
      mocks.locale = locale;
      mocks.isAdEnabled.mockReturnValue(false);
      mocks.profileExample.mockReturnValue(createElement("div"));

      const html = await renderHomePage();
      const links = html.match(/<section[^>]+aria-labelledby="related-tools-heading"[^>]*>[\s\S]*?<\/section>/)?.[0] ?? "";
      const paths = [...links.matchAll(/href="([^"]*)"/g)].map((match) => match[1]);
      const expected = locale === "es"
        ? ["/anonymous-story-viewer"]
        : ["/anonymous-story-viewer", "/comment-viewer", "/post-viewer"];

      expect(paths).toEqual(expected.map((path) => `/${locale}${path}`));
      expect(html).not.toContain("igfollowerexporter.com");
      expect(html.indexOf('id="features"')).toBeLessThan(html.indexOf('id="related-tools-heading"'));
      const example = html.match(/<section[^>]+aria-labelledby="profile-example-heading"[^>]*>[\s\S]*?<\/section>/)?.[0] ?? "";
      expect(example.includes(`href="/${locale}/highlights-viewer"`)).toBe(locale !== "es");
      expect(example).not.toContain("Use the ");
    },
  );

  it("advertises public post viewing in the WebApplication schema", async () => {
    mocks.isAdEnabled.mockReturnValue(false);
    mocks.profileExample.mockReturnValue(createElement("div", null, "Provider example card"));
    const html = await renderHomePage();
    const schemas = JSON.parse(html.match(/<script type="application\/ld\+json">(.+?)<\/script>/)![1]);
    const app = schemas.find((schema: { "@type": string }) => schema["@type"] === "WebApplication");
    expect(app.featureList).toContain("View public Instagram posts");
    expect(app.featureList).toContain("View public Instagram story highlights");
  });

  it("passes the server kill switch to the search form without hiding the example", async () => {
    vi.stubEnv("PROFILE_LOOKUP_ENABLED", "false");
    mocks.isAdEnabled.mockReturnValue(false);
    mocks.profileExample.mockReturnValue(createElement("div", null, "Provider example card"));

    const html = await renderHomePage();
    expect(html).toContain("Profile lookup is temporarily unavailable");
    expect(html).toContain("Provider example card");
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>View Profile<\/button>/);
  });

  it.each([
    ["About", AboutPage],
    ["Privacy Policy", PrivacyPage],
    ["Terms of Service", TermsPage],
    ["Contact", ContactPage],
  ])("keeps the %s page available while lookups are paused", (heading, Page) => {
    vi.stubEnv("PROFILE_LOOKUP_ENABLED", "false");
    const html = renderToStaticMarkup(createElement(Page));
    expect(html).toContain(heading);
  });
});
