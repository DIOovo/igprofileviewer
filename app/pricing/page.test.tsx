// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createElement } from "react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(cleanup);

vi.mock("next/link", async () => {
  const { createElement } = await import("react");
  return {
    default: (props: { href?: string; children?: ReactNode }) =>
      createElement("a", { href: props.href }, props.children),
  };
});

import PricingPage, { metadata } from "./page";
import {
  buildPricingFaqPageSchema,
  PRICING_DESCRIPTION,
  PRICING_FAQ_ITEMS,
} from "@/lib/pricing";

describe("Pricing page", () => {
  it("renders the H1, four plans in order, and the Most Popular badge", () => {
    render(createElement(PricingPage));
    expect(screen.getByRole("heading", { level: 1, name: "Pricing" })).toBeTruthy();
    expect(
      screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent),
    ).toEqual(["Plus", "Pro", "Team", "Free"]);
    expect(screen.getByText("Most Popular")).toBeTruthy();
  });

  it("shows the trust bar and the all-plans-include section", () => {
    render(createElement(PricingPage));
    for (const text of ["No signup for free tier", "Public data only"]) {
      expect(screen.getAllByText(text).length).toBeGreaterThan(0);
    }
    expect(screen.queryByText("Secure checkout")).toBeNull();
    expect(screen.queryByText("Cancel anytime", { selector: "li" })).toBeNull();
    expect(screen.getByRole("heading", { level: 2, name: "All plans include" })).toBeTruthy();
  });

  it("renders all pricing FAQ questions from the single source", () => {
    render(createElement(PricingPage));
    const schema = buildPricingFaqPageSchema();
    expect(PRICING_FAQ_ITEMS).toHaveLength(7);
    PRICING_FAQ_ITEMS.forEach((item, index) => {
      expect(screen.getByText(item.question)).toBeTruthy();
      expect(screen.getByText(item.answer)).toBeTruthy();
      expect(schema.mainEntity[index].name).toBe(item.question);
      expect(schema.mainEntity[index].acceptedAnswer.text).toBe(item.answer);
    });
  });

  it("renders parseable FAQPage, SoftwareApplication, and BreadcrumbList JSON-LD", () => {
    const { container } = render(createElement(PricingPage));
    const script = container.querySelector('script[type="application/ld+json"]');
    expect(script).toBeTruthy();
    const schemas = JSON.parse(script!.textContent ?? "") as Array<{ "@type": string }>;
    expect(schemas.map((schema) => schema["@type"])).toEqual([
      "FAQPage",
      "SoftwareApplication",
      "BreadcrumbList",
    ]);
  });

  it("toggles every paid plan to its yearly price", () => {
    render(createElement(PricingPage));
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

  it("keeps the toggle stateful with active yearly checkout buttons", () => {
    render(createElement(PricingPage));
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

  it("links the free plan and the bottom CTA back to the profile viewer", () => {
    render(createElement(PricingPage));
    expect(screen.getByRole("link", { name: "Start free" }).getAttribute("href")).toBe("/#search");
    expect(screen.getByRole("link", { name: "View a profile" }).getAttribute("href")).toBe("/#search");
  });

  it("renders the extra credit packs with 12-month validity notes", () => {
    render(createElement(PricingPage));
    expect(screen.getByRole("heading", { level: 2, name: "Extra credit packs" })).toBeTruthy();
    expect(screen.getByText("Pack A")).toBeTruthy();
    expect(screen.getByText("Pack B")).toBeTruthy();
    expect(screen.getByText("1,000 credits")).toBeTruthy();
    expect(screen.getByText("2,500 credits")).toBeTruthy();
    expect(screen.getByText("Valid for 12 months")).toBeTruthy();
    expect(screen.getByText("Can be combined with monthly credits")).toBeTruthy();
    expect(screen.getByText("Does not refresh monthly")).toBeTruthy();
  });

  it("sets pricing metadata title, canonical, and robots", () => {
    expect(metadata.title).toBe("Pricing — Instagram Profile Viewer Plans | ScanInsta");
    expect(metadata.description).toBe(PRICING_DESCRIPTION);
    expect(metadata.alternates?.canonical).toBe("/pricing");
    expect(metadata.robots).toEqual({ index: true, follow: true });
  });

  it("gives icon-only comparison cells screen-reader text", () => {
    render(createElement(PricingPage));
    // CSV export (Plus/Pro/Team) and API (Team) are the only check-mark cells.
    expect(screen.getAllByText("Included")).toHaveLength(4);
    expect(screen.getAllByText("Not included")).toHaveLength(14);
  });

  it("shows the Free monthly-credits cell as text, not a dash icon", () => {
    render(createElement(PricingPage));
    expect(screen.getByText("No monthly credits")).toBeTruthy();
    // The daily free allowance stays in the daily allowance row.
    expect(screen.getByText("3 / day")).toBeTruthy();
  });
});
