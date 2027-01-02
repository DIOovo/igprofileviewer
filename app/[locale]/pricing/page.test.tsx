// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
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
    getLocale: () => Promise.resolve(mockLocale.value),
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
  headers: () => mockRequestHeaders,
}));

const { mockIsFreeTierEnabled, mockResolveCurrency, mockLocale, mockRequestHeaders } = vi.hoisted(() => ({
  mockIsFreeTierEnabled: vi.fn(() => Promise.resolve(true)),
  mockResolveCurrency: vi.fn<() => Promise<"USD" | "EUR">>(
    () => Promise.resolve("USD"),
  ),
  mockLocale: { value: "en" },
  mockRequestHeaders: new Map<string, string>(),
}));

vi.mock("@/lib/feature-flags", () => ({
  isFreeTierEnabled: mockIsFreeTierEnabled,
}));

vi.mock("@/lib/currency-server", () => ({
  resolveCurrency: mockResolveCurrency,
}));

import PricingPage, { generateMetadata } from "./page";
import en from "@/messages/en.json";
import de from "@/messages/de.json";
import fr from "@/messages/fr.json";
import ptBr from "@/messages/pt-br.json";
import {
  buildPricingFaqPageSchema,
  PRICING_DESCRIPTION,
  PRICING_FAQ_ITEMS,
  getPricingFaqItems,
} from "@/lib/pricing";

async function renderPage() {
  const element = await PricingPage();
  return render(element);
}

describe("Pricing page (free tier enabled)", () => {
  beforeEach(() => {
    mockIsFreeTierEnabled.mockResolvedValue(true);
    mockResolveCurrency.mockResolvedValue("USD");
    mockLocale.value = "en";
  });

  it("renders the H1, four plans in order, and the Most Popular badge", async () => {
    await renderPage();
    expect(screen.getByRole("heading", { level: 1, name: "Pricing" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Monthly" }));
    expect(
      screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent),
    ).toEqual(["Plus", "Pro", "Team", "Free"]);
    expect(screen.getByText("Most Popular")).toBeTruthy();
  });

  it("shows the trust bar and the all-plans-include section", async () => {
    await renderPage();
    for (const text of ["Sign in to ScanInsta for free lookups", "Public data only"]) {
      expect(screen.getAllByText(text).length).toBeGreaterThan(0);
    }
    expect(screen.queryByText("Secure checkout")).toBeNull();
    expect(screen.queryByText("Cancel anytime", { selector: "li" })).toBeNull();
    expect(screen.getByRole("heading", { level: 2, name: "All plans include" })).toBeTruthy();
  });

  it("renders all pricing FAQ questions from the single source", async () => {
    await renderPage();
    const schema = buildPricingFaqPageSchema(true);
    expect(PRICING_FAQ_ITEMS).toHaveLength(8);
    PRICING_FAQ_ITEMS.forEach((item, index) => {
      expect(screen.getByText(item.question)).toBeTruthy();
      expect(schema.mainEntity[index].name).toBe(item.question);
      expect(schema.mainEntity[index].acceptedAnswer.text).toBe(item.answer);
    });
    expect(
      screen.getAllByText(/Each viewer tool offers 1 free lookup per UTC day/).length,
    ).toBeGreaterThan(0);
  });

  it("renders parseable FAQPage, SoftwareApplication, and BreadcrumbList JSON-LD", async () => {
    const { container } = await renderPage();
    const script = container.querySelector('script[type="application/ld+json"]');
    expect(script).toBeTruthy();
    const schemas = JSON.parse(script!.textContent ?? "") as Array<{ "@type": string }>;
    expect(schemas.map((schema) => schema["@type"])).toEqual([
      "FAQPage",
      "SoftwareApplication",
      "BreadcrumbList",
    ]);
  });

  it("does not render the standalone One-Time Pass promotion", async () => {
    await renderPage();
    expect(screen.queryByRole("heading", { level: 2, name: "One-Time Pass" })).toBeNull();
    expect(screen.queryByText("Use any supported premium tool once.")).toBeNull();
    expect(screen.queryByRole("button", { name: "Buy One-Time Pass" })).toBeNull();
    expect(screen.queryByText("Comment Viewer currently uses Credits and does not accept One-Time Pass.")).toBeNull();
  });

  it("uses currency-neutral Credits wording in both Pricing FAQs for all four languages", () => {
    for (const messages of [en, de, fr, ptBr]) {
      expect(messages.pricing.faq.a2).not.toMatch(/\$9|9 \$|US\$ 9/);
      expect(messages.pricing.faq.a2Paid).not.toMatch(/\$9|9 \$|US\$ 9/);
      expect(messages.pricing.faq.a2).not.toMatch(/One-Time Pass/);
      expect(messages.pricing.faq.a2Paid).not.toMatch(/One-Time Pass/);
    }
  });

  it("toggles every paid plan to its yearly price", async () => {
    await renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Monthly" }));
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
    expect(screen.getAllByText(/Pack A — €8\.05 for 1,000 Credits; Pack B — €17\.00 for 2,500 Credits/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Pack A — \$9 for 1,000 Credits/)).toBeNull();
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

  it("shows the adaptive currency notice and hides the fixed currency selector for Dodo", async () => {
    vi.stubEnv("BILLING_PROVIDER", "dodo");
    try {
      mockResolveCurrency.mockResolvedValue("USD");
      const result = await renderPage();
      expect(screen.getByText(en.pricing.adaptiveCurrencyNotice)).toBeTruthy();
      expect(screen.queryByRole("group", { name: "Currency" })).toBeNull();
      expect(result.container.textContent).toContain("$9");
      expect(result.container.textContent).not.toContain("€8.05");
    } finally { vi.unstubAllEnvs(); }
  });

  it("keeps the toggle stateful with active yearly checkout buttons", async () => {
    await renderPage();
    const packs = screen.getByRole("button", { name: "Credit packs" });
    const monthly = screen.getByRole("button", { name: "Monthly" });
    const yearly = screen.getByRole("button", { name: "Yearly" });
    expect(packs.getAttribute("aria-pressed")).toBe("true");
    expect(monthly.getAttribute("aria-pressed")).toBe("false");
    expect(yearly.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(monthly);
    expect(packs.getAttribute("aria-pressed")).toBe("false");
    expect(monthly.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(yearly);
    expect(monthly.getAttribute("aria-pressed")).toBe("false");
    expect(yearly.getAttribute("aria-pressed")).toBe("true");
    expect((screen.getByRole("button", { name: "Get Plus" }) as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByRole("button", { name: "Get Pro" }) as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByRole("button", { name: "Get Team" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("links the Free plan to home and keeps the bottom CTA on Profile Viewer", async () => {
    await renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Monthly" }));
    expect(screen.getByRole("link", { name: "Start with Profile Viewer" }).getAttribute("href")).toBe("/");
    expect(screen.getByRole("link", { name: "View a profile" }).getAttribute("href")).toBe("/#search");
  });

  it.each([
    ["en", "/#search"],
    ["de", "/de#search"],
    ["fr", "/fr#search"],
    ["pt-br", "/pt-br#search"],
    ["es", "/es#search"],
  ])("sends the %s Start free CTA directly to the profile form", async (locale, href) => {
    mockLocale.value = locale;
    try {
      await renderPage();
      expect(screen.getByRole("link", { name: "Start free" }).getAttribute("href")).toBe(href);
    } finally {
      mockLocale.value = "en";
    }
  });

  it("renders the extra credit packs with 12-month validity notes", async () => {
    await renderPage();
    expect(screen.getByRole("heading", { level: 2, name: "Extra credit packs" })).toBeTruthy();
    expect(screen.getByText(/Buy credits as needed without a subscription/)).toBeTruthy();
    expect(screen.getByText("Pack A")).toBeTruthy();
    expect(screen.getByText("Pack B")).toBeTruthy();
    expect(screen.getByText("1,000 credits")).toBeTruthy();
    expect(screen.getByText("2,500 credits")).toBeTruthy();
    expect(screen.getByText("Valid for 12 months")).toBeTruthy();
    expect(screen.getByText("Can be combined with monthly credits")).toBeTruthy();
    expect(screen.getByText("Does not refresh monthly")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Buy" })).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Get Pro" })).toBeNull();
  });

  it.each([
    { locale: "pt-br", country: "BR", provider: "waffo", visible: true },
    { locale: "en", country: "BR", provider: "waffo", visible: false },
    { locale: "es", country: "BR", provider: "waffo", visible: false },
    { locale: "pt-br", country: "PT", provider: "waffo", visible: false },
    { locale: "pt-br", country: null, provider: "waffo", visible: false },
    { locale: "pt-br", country: "BR", provider: "dodo", visible: false },
  ])("shows one Brazilian payment dialog for $locale / $country / $provider only when eligible", async ({ locale, country, provider, visible }) => {
    mockLocale.value = locale;
    if (country) mockRequestHeaders.set("x-vercel-ip-country", country);
    vi.stubEnv("BILLING_PROVIDER", provider);
    sessionStorage.clear();
    const show = HTMLDialogElement.prototype.showModal;
    const close = HTMLDialogElement.prototype.close;
    HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    HTMLDialogElement.prototype.close = function () {
      this.open = false;
      this.dispatchEvent(new Event("close"));
    };
    try {
      const page = await renderPage();
      const dialog = screen.queryByRole("dialog", { name: "brazilPaymentsTitle" });
      expect(Boolean(dialog)).toBe(visible);
      expect(screen.queryByText("creditPackBrazilPaymentNotice")).toBeNull();
      if (dialog) {
        for (const method of ["Pix", "Boleto", "Mercado Pago", "PicPay"]) {
          expect(within(dialog).getByText(method)).toBeTruthy();
        }
        fireEvent.click(within(dialog).getByRole("button", { name: "brazilPaymentsClose" }));
        expect(screen.queryByRole("dialog")).toBeNull();
        page.unmount();
        await renderPage();
        expect(screen.queryByRole("dialog")).toBeNull();
      }
    } finally {
      HTMLDialogElement.prototype.showModal = show;
      HTMLDialogElement.prototype.close = close;
      mockLocale.value = "en";
      mockRequestHeaders.clear();
      sessionStorage.clear();
      vi.unstubAllEnvs();
    }
  });

  it("reopens credit packs when following the existing anchor after choosing a subscription", async () => {
    await renderPage();
    const originalURL = window.location.href;
    try {
      const monthly = screen.getByRole("button", { name: "Monthly" });
      const packs = screen.getByRole("button", { name: "Credit packs" });
      fireEvent.click(monthly);
      window.history.replaceState(window.history.state, "", "#credit-packs");
      fireEvent(window, new Event("hashchange"));
      expect(packs.getAttribute("aria-pressed")).toBe("true");
      expect(screen.getAllByRole("button", { name: "Buy" })).toHaveLength(2);
      fireEvent.click(monthly);
      expect(window.location.hash).toBe("");
      expect(screen.queryByRole("heading", { name: "Extra credit packs" })).toBeNull();
    } finally {
      window.history.replaceState(window.history.state, "", originalURL);
    }
  });

  it("sets pricing metadata title, canonical, and robots", async () => {
    const metadata = await generateMetadata({ params: Promise.resolve({ locale: "en" }) });
    expect(metadata.title).toBe("Pricing — Instagram Profile Viewer Plans | ScanInsta");
    expect(metadata.description).toBe(PRICING_DESCRIPTION);
    expect(metadata.alternates?.canonical).toBe("https://scaninsta.com/pricing");
    expect(metadata.robots).toEqual({ index: true, follow: true });
  });

  it("does not advertise unavailable comparison features", async () => {
    await renderPage();
    expect(screen.queryByText("Batch limit per run")).toBeNull();
    expect(screen.queryByText("CSV export")).toBeNull();
    expect(screen.queryByText("Tracked profiles")).toBeNull();
    expect(screen.queryByText("API")).toBeNull();
    expect(screen.queryByText("Seats")).toBeNull();
  });

  it("shows the Free monthly-credits cell as text, not a dash icon", async () => {
    await renderPage();
    expect(screen.getByText("No monthly credits")).toBeTruthy();
  });
});

describe("Pricing page (free tier disabled)", () => {
  beforeEach(() => {
    mockIsFreeTierEnabled.mockResolvedValue(false);
    mockResolveCurrency.mockResolvedValue("USD");
  });

  it("renders the Free card with an explicit Profile Viewer destination", async () => {
    await renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Monthly" }));
    const planHeadings = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(planHeadings).toEqual(["Plus", "Pro", "Team", "Free"]);
    expect(screen.getByRole("link", { name: "Start with Profile Viewer" }).getAttribute("href")).toBe("/");
    expect(screen.getByText("For occasional free checks of public Instagram profiles, posts, Stories, Highlights lists and comments.")).toBeTruthy();
    expect(screen.getByText("Comment Viewer — 1 free first-page lookup/day")).toBeTruthy();
    expect(screen.queryByText("3 standard viewer lookups a day")).toBeNull();
  });

  it("keeps the Free comparison column and Comment Viewer FAQ without standard free-tier claims", async () => {
    await renderPage();
    expect(screen.queryByText("No signup for free tier")).toBeNull();
    expect(screen.getByText("Is there a free plan?")).toBeTruthy();
    expect(screen.getByText("No monthly credits")).toBeTruthy();
    expect(screen.queryByText("3 / day")).toBeNull();
  });

  it("includes the Comment Viewer Free offer in SoftwareApplication JSON-LD", async () => {
    const { container } = await renderPage();
    const script = container.querySelector('script[type="application/ld+json"]');
    expect(script).toBeTruthy();
    const schemas = JSON.parse(script!.textContent ?? "") as Array<{ "@type": string }>;
    expect(schemas.map((schema) => schema["@type"])).toEqual([
      "FAQPage",
      "SoftwareApplication",
      "BreadcrumbList",
    ]);
  });

  it("describes only the independent Comment Viewer free lookup when the standard free tier is disabled", async () => {
    const metadata = await generateMetadata({ params: Promise.resolve({ locale: "en" }) });
    expect(metadata.description).not.toContain("Free to start");
    expect(metadata.description).toContain("Get one free daily lookup");
    expect(metadata.description).toContain("signing in to ScanInsta");
    expect(metadata.description).toContain("Paid plans add monthly Credits");
  });

  it("renders all 8 FAQ items with the independent Comment Viewer free answer", async () => {
    await renderPage();
    const schema = buildPricingFaqPageSchema(false);
    expect(schema.mainEntity).toHaveLength(8);
    expect(
      schema.mainEntity.find((item: { name: string }) => item.name === "Is there a free plan?")
        ?.acceptedAnswer.text,
    ).toContain("one free lookup per tool per UTC day");
  });

  it("shows the per-tool daily free preview subtitle and the existing bottom CTA", async () => {
    await renderPage();
    expect(screen.getByText("Each viewer tool includes 1 free lookup per UTC day after signing in. Upgrade when you need more lookups.")).toBeTruthy();
    expect(screen.getByText("Choose a plan")).toBeTruthy();
    expect(screen.getByText(/1 lookup per tool per UTC day.*Paid plans from \$9\/month/)).toBeTruthy();
  });

  it("recommends the independent Free Comment Viewer experience", async () => {
    await renderPage();
    expect(screen.getByText("Recommended: Free — 1 lookup per tool per day")).toBeTruthy();
    expect(screen.getByText("Occasional checks of public Instagram profiles, posts and stories")).toBeTruthy();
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


describe("Pricing purchase cancellation", () => {
  it("clears an abandoned login intent on return, including BFCache pageshow", async () => {
    sessionStorage.setItem("scaninsta:pass-checkout-intent", "abandoned");
    const { default: PricingPlans } = await import("@/components/PricingPlans");
    render(createElement(PricingPlans, null, null));
    expect(sessionStorage.getItem("scaninsta:pass-checkout-intent")).toBeNull();
    sessionStorage.setItem("scaninsta:pass-checkout-intent", "abandoned again");
    fireEvent(window, new Event("pageshow"));
    expect(sessionStorage.getItem("scaninsta:pass-checkout-intent")).toBeNull();
  });
});
