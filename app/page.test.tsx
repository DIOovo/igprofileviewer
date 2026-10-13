import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  isAdEnabled: vi.fn(),
  profileExample: vi.fn(),
}));

vi.mock("@/lib/ads", () => ({ isAdEnabled: mocks.isAdEnabled }));
vi.mock("@/lib/feature-flags", () => ({ isFreeTierEnabled: () => Promise.resolve(true) }));
vi.mock("@/components/ProfileExample", () => ({
  default: mocks.profileExample,
}));

import HomePage, { revalidate } from "./page";
import * as pageModule from "./page";
import AboutPage from "./about/page";
import PrivacyPage from "./privacy/page";
import TermsPage from "./terms/page";
import ContactPage from "./contact/page";

afterEach(() => vi.unstubAllEnvs());

describe("home page ISR shell", () => {
  it("uses free-to-start descriptions and an AggregateOffer in JSON-LD", async () => {
    mocks.isAdEnabled.mockReturnValue(false);
    mocks.profileExample.mockResolvedValue(createElement("div", null, "Provider example card"));
    const html = renderToStaticMarkup(await HomePage());
    const match = html.match(/<script type="application\/ld\+json">(.+?)<\/script>/);
    expect(match).toBeTruthy();
    const schemas = JSON.parse(match![1]);
    const organizationSchema = schemas.find((schema: { "@type": string }) => schema["@type"] === "Organization");
    const websiteSchema = schemas.find((schema: { "@type": string }) => schema["@type"] === "WebSite");
    const webApplicationSchema = schemas.find((schema: { "@type": string }) => schema["@type"] === "WebApplication");

    for (const schema of [organizationSchema, websiteSchema, webApplicationSchema]) {
      expect(schema.description).toContain("Free to start.");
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

  it("uses a 24-hour ISR window and renders the example into HTML", async () => {
    mocks.isAdEnabled.mockReturnValue(false);
    mocks.profileExample.mockResolvedValue(createElement("div", null, "Provider example card"));

    const html = renderToStaticMarkup(await HomePage());

    expect(revalidate).toBe(86_400);
    expect("dynamic" in pageModule).toBe(false);
    expect(html).toContain("See what you get");
    expect(html).toContain("Provider example card");
    expect(html).not.toContain("Loading example");
    expect(html.indexOf("See what you get")).toBeLessThan(html.indexOf("How it works"));
    expect(html).not.toContain("Advertisement");
    expect(html).not.toContain('class="mt-10"');
    expect(html).toContain('href="/guides"');
    expect(html).toContain('href="/post-viewer"');
    expect(html).toContain('href="/highlights-viewer"');
    expect(html).not.toContain('<section class="container-page py-14"></section>');
  });

  it("advertises public post viewing in the WebApplication schema", async () => {
    mocks.isAdEnabled.mockReturnValue(false);
    mocks.profileExample.mockResolvedValue(createElement("div", null, "Provider example card"));
    const html = renderToStaticMarkup(await HomePage());
    const schemas = JSON.parse(html.match(/<script type="application\/ld\+json">(.+?)<\/script>/)![1]);
    const app = schemas.find((schema: { "@type": string }) => schema["@type"] === "WebApplication");
    expect(app.featureList).toContain("View public Instagram posts");
    expect(app.featureList).toContain("View public Instagram story highlights");
  });

  it("passes the server kill switch to the search form without hiding the example", async () => {
    vi.stubEnv("PROFILE_LOOKUP_ENABLED", "false");
    mocks.isAdEnabled.mockReturnValue(false);
    mocks.profileExample.mockResolvedValue(createElement("div", null, "Provider example card"));

    const html = renderToStaticMarkup(await HomePage());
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
