// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createElement } from "react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

afterEach(cleanup);

vi.mock("next/link", async () => {
  const { createElement } = await import("react");
  return {
    default: (props: { href?: string; children?: ReactNode }) =>
      createElement("a", { href: props.href }, props.children),
  };
});

vi.mock("next-intl/server", async () => {
  const { getT } = await import("@/tests/intl-helpers");
  return {
    getTranslations: (ns: string) => Promise.resolve(getT(ns)),
    getLocale: () => Promise.resolve("en"),
  };
});

vi.mock("next-intl", async () => {
  const { getT } = await import("@/tests/intl-helpers");
  return {
    useTranslations: (ns: string) => getT(ns),
    useLocale: () => "en",
  };
});

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

vi.mock("next/headers", () => ({
  cookies: () => new Map<string, { value: string }>(),
  headers: () => new Map<string, string>(),
}));

const { mockIsFreeTierEnabled, mockResolveCurrency } = vi.hoisted(() => ({
  mockIsFreeTierEnabled: vi.fn(() => Promise.resolve(true)),
  mockResolveCurrency: vi.fn<() => Promise<"USD" | "EUR">>(
    () => Promise.resolve("USD"),
  ),
}));

vi.mock("@/lib/feature-flags", () => ({
  isFreeTierEnabled: mockIsFreeTierEnabled,
}));

vi.mock("@/lib/currency-server", () => ({
  resolveCurrency: mockResolveCurrency,
}));

import PricingPage, { generateMetadata } from "./page";
import {
  buildPricingFaqPageSchema,
  PRICING_DESCRIPTION,
  PRICING_FAQ_ITEMS,
  getPricingFaqItems,
} from "@/lib/pricing";

async function renderPage() {
  const element = await PricingPage({ searchParams: Promise.resolve({}) });
  return render(element);
}

describe("Pricing page (free tier enabled)", () => {
  beforeEach(() => {
    mockIsFreeTierEnabled.mockResolvedValue(true);
    mockResolveCurrency.mockResolvedValue("USD");
  });

  it("renders the H1, four plans in order, and the Most Popular badge", async () => {
    await renderPage();
    expect(screen.getByRole("heading", { level: 1, name: "Pricing" })).toBeTruthy();
    expect(
      screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent),
    ).toEqual(["Plus", "Pro", "Team", "Free"]);
    expect(screen.getByText("Most Popular")).toBeTruthy();
  });

  it("shows the trust bar and the all-plans-include section", async () => {
    await renderPage();
    for (const text of ["No signup for free tier", "Public data only"]) {
      expect(screen.getAllByText(text).length).toBeGreaterThan(0);
    }
    expect(screen.queryByText("Secure checkout")).toBeNull();
    expect(screen.queryByText("Cancel anytime", { selector: "li" })).toBeNull();
    expect(screen.getByRole("heading", { level: 2, name: "All plans include" })).toBeTruthy();
  });

  it("renders all pricing FAQ questions from the single source", async () => {
    await renderPage();
    const schema = buildPricingFaqPageSchema(true);
    expect(PRICING_FAQ_ITEMS).toHaveLength(7);
    PRICING_FAQ_ITEMS.forEach((item, index) => {
      expect(screen.getByText(item.question)).toBeTruthy();
      expect(screen.getByText(item.answer)).toBeTruthy();
      expect(schema.mainEntity[index].name).toBe(item.question);
      expect(schema.mainEntity[index].acceptedAnswer.text).toBe(item.answer);
    });
  });

  it("renders parseable FAQPage, SoftwareApplication, and BreadcrumbList JSON-LD", async () => {
    const { container } = await renderPage();
    const script = container.querySelector('script[type="application/ld+json"]');
    expect(script).toBeTruthy();
    const schemas = JSON.parse(script!.textContent ?? "") as Array<{ "@type": string }>;
    expect(schemas.map((schema) => schema["@type"])).toEqual([
      "FAQPage",
      "SoftwareApplication",
      "Product",
      "BreadcrumbList",
    ]);
  });

  it("renders the One-Time Pass with the verified fixed price and purchase action", async () => {
    await renderPage();
    expect(screen.getByRole("heading", { level: 2, name: "One-Time Pass" })).toBeTruthy();
    expect(screen.getByText("Use any supported premium tool once.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Buy One-Time Pass" })).toBeTruthy();
    expect(screen.queryByText("Apple Pay · Google Pay · Credit/Debit Cards")).toBeNull();
    expect(screen.getAllByText("$2.99").length).toBeGreaterThan(0);
  });

  it("toggles every paid plan to its yearly price", async () => {
    await renderPage();
    expect(screen.getAllByText("$9").length).toBeGreaterThan(0);
    expect(screen.getByText("$29")).toBeTruthy();
    expect(screen.getByText("$79")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Get Team" }) as HTMLButtonElement).disabled).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Yearly" }));

    expect(screen.getByText("$90")).toBeTruthy();
    expect(screen.getByText("$290")).toBeTruthy();
    expect(screen.getByText("$790")).toBeTruthy();
    expect(screen.getAllByText("Save 2 months")).toHaveLength(3);
    expect((screen.getByRole("button", { name: "Get Team" }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryByText("$948")).toBeNull();
  });

  it("renders fixed EUR plan, pack, comparison, FAQ, and JSON-LD prices", async () => {
    mockResolveCurrency.mockResolvedValue("EUR");
    const { container } = await renderPage();
    const metadata = await generateMetadata({
      params: Promise.resolve({ locale: "en" }),
    });

    for (const price of ["€8.05", "€25.95", "€70.70", "€17.00"]) {
      expect(screen.getAllByText(price).length).toBeGreaterThan(0);
    }
    expect(screen.getByText(/Plus costs €8\.05 per month or €80\.55 per year/)).toBeTruthy();
    expect(screen.getByText(/Extra credit packs cost €8\.05 for 1,000 credits or €17\.00 for 2,500 credits/)).toBeTruthy();
    expect(metadata.description).toContain("from €8.05/month");

    fireEvent.click(screen.getByRole("button", { name: "Yearly" }));
    for (const price of ["€80.55", "€259.54", "€707.02"]) {
      expect(screen.getByText(price)).toBeTruthy();
    }

    const schemas = JSON.parse(
      container.querySelector('script[type="application/ld+json"]')?.textContent ?? "[]",
    ) as Array<{ "@type": string; highPrice?: string; offers?: { highPrice: string; priceCurrency: string }; mainEntity?: Array<{ acceptedAnswer: { text: string } }> }>;
    const software = schemas.find((schema) => schema["@type"] === "SoftwareApplication");
    const faq = schemas.find((schema) => schema["@type"] === "FAQPage");
    expect(software?.offers).toMatchObject({ highPrice: "70.70", priceCurrency: "EUR" });
    expect(faq?.mainEntity?.[0].acceptedAnswer.text).toContain("€707.02 per year");
  });

  it("keeps the toggle stateful with active yearly checkout buttons", async () => {
    await renderPage();
    const monthly = screen.getByRole("button", { name: "Monthly" });
    const yearly = screen.getByRole("button", { name: "Yearly" });
    expect(monthly.getAttribute("aria-pressed")).toBe("true");
    expect(yearly.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(yearly);
    expect(monthly.getAttribute("aria-pressed")).toBe("false");
    expect(yearly.getAttribute("aria-pressed")).toBe("true");
    expect((screen.getByRole("button", { name: "Get Plus" }) as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByRole("button", { name: "Get Pro" }) as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByRole("button", { name: "Get Team" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("links the free plan and the bottom CTA back to the profile viewer", async () => {
    await renderPage();
    expect(screen.getByRole("link", { name: "Start free" }).getAttribute("href")).toBe("/#search");
    expect(screen.getByRole("link", { name: "View a profile" }).getAttribute("href")).toBe("/#search");
  });

  it("renders the extra credit packs with 12-month validity notes", async () => {
    await renderPage();
    expect(screen.getByRole("heading", { level: 2, name: "Extra credit packs" })).toBeTruthy();
    expect(screen.getByText("Pack A")).toBeTruthy();
    expect(screen.getByText("Pack B")).toBeTruthy();
    expect(screen.getByText("1,000 credits")).toBeTruthy();
    expect(screen.getByText("2,500 credits")).toBeTruthy();
    expect(screen.getByText("Valid for 12 months")).toBeTruthy();
    expect(screen.getByText("Can be combined with monthly credits")).toBeTruthy();
    expect(screen.getByText("Does not refresh monthly")).toBeTruthy();
  });

  it("sets pricing metadata title, canonical, and robots", async () => {
    const metadata = await generateMetadata({ params: Promise.resolve({ locale: "en" }) });
    expect(metadata.title).toBe("Pricing — Instagram Profile Viewer Plans | ScanInsta");
    expect(metadata.description).toBe(PRICING_DESCRIPTION);
    expect(metadata.alternates?.canonical).toBe("https://scaninsta.com/pricing");
    expect(metadata.robots).toEqual({ index: true, follow: true });
  });

  it("gives icon-only comparison cells screen-reader text", async () => {
    await renderPage();
    expect(screen.getAllByText("Included")).toHaveLength(4);
    expect(screen.getAllByText("Not included")).toHaveLength(14);
  });

  it("shows the Free monthly-credits cell as text, not a dash icon", async () => {
    await renderPage();
    expect(screen.getByText("No monthly credits")).toBeTruthy();
    expect(screen.getByText("3 / day")).toBeTruthy();
  });
});

describe("Pricing page (free tier disabled)", () => {
  beforeEach(() => {
    mockIsFreeTierEnabled.mockResolvedValue(false);
    mockResolveCurrency.mockResolvedValue("USD");
  });

  it("does not render the Free plan card or Start free button", async () => {
    await renderPage();
    const planHeadings = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(planHeadings).toEqual(["Plus", "Pro", "Team"]);
    expect(planHeadings).not.toContain("Free");
    expect(screen.queryByText("Start free")).toBeNull();
    expect(screen.queryByRole("link", { name: "Start free" })).toBeNull();
  });

  it("omits the Free comparison column, free trust item, and free-tier FAQ", async () => {
    await renderPage();
    expect(screen.queryByText("No signup for free tier")).toBeNull();
    expect(screen.queryByText("Is there a free plan?")).toBeNull();
    expect(screen.queryByText("3 / day")).toBeNull();
  });

  it("omits SoftwareApplication JSON-LD but keeps FAQPage and BreadcrumbList", async () => {
    const { container } = await renderPage();
    const script = container.querySelector('script[type="application/ld+json"]');
    expect(script).toBeTruthy();
    const schemas = JSON.parse(script!.textContent ?? "") as Array<{ "@type": string }>;
    expect(schemas.map((schema) => schema["@type"])).toEqual([
      "FAQPage",
      "Product",
      "BreadcrumbList",
    ]);
  });

  it("strips the free-tier sentence from metadata description", async () => {
    const metadata = await generateMetadata({ params: Promise.resolve({ locale: "en" }) });
    expect(metadata.description).not.toContain("Free to start");
    expect(metadata.description).toContain("Paid plans");
  });

  it("renders 6 FAQ items (Is there a free plan? removed)", async () => {
    await renderPage();
    const schema = buildPricingFaqPageSchema(false);
    expect(schema.mainEntity).toHaveLength(6);
    expect(schema.mainEntity.every((item: { name: string }) => item.name !== "Is there a free plan?")).toBe(true);
  });

  it("shows paid-only subtitle and bottom CTA", async () => {
    await renderPage();
    expect(screen.getByText("Upgrade when you need to check profiles in bulk.")).toBeTruthy();
    expect(screen.getByText("Choose a plan")).toBeTruthy();
    expect(screen.getByText("Plans start at $9/month. No signup needed to browse.")).toBeTruthy();
  });

  it("replaces 'Recommended: Free' with 'Recommended: Plus' in use-case cards", async () => {
    await renderPage();
    expect(screen.queryByText("Recommended: Free")).toBeNull();
    expect(screen.getAllByText("Recommended: Plus").length).toBeGreaterThanOrEqual(1);
  });

  it("rewrites FAQ answers to remove free-plan references", async () => {
    await renderPage();
    const items = getPricingFaqItems(false);
    const costItem = items.find((i) => i.question === "How much does ScanInsta cost?");
    expect(costItem?.answer).not.toContain("free plan");
    expect(screen.getByText(costItem!.answer)).toBeTruthy();

    const accountItem = items.find((i) => i.question === "Do I need an account to pay?");
    expect(accountItem?.answer).not.toContain("free plan does not require");
    expect(screen.getByText(accountItem!.answer)).toBeTruthy();
  });

  it("keeps FAQPage JSON-LD in sync with visible FAQ items", async () => {
    const { container } = await renderPage();
    const script = container.querySelector('script[type="application/ld+json"]');
    const schemas = JSON.parse(script!.textContent ?? "") as Array<{ "@type": string; mainEntity?: Array<{ name: string }> }>;
    const faqSchema = schemas.find((s) => s["@type"] === "FAQPage");
    const visibleQuestions = getPricingFaqItems(false).map((i) => i.question);
    expect(faqSchema?.mainEntity?.map((e) => e.name)).toEqual(visibleQuestions);
  });
});
