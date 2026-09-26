import { describe, expect, it } from "vitest";
import {
  ALL_PLANS_INCLUDE,
  buildPricingFaqPageSchema,
  COMPARISON_ROWS,
  CREDIT_PACK_NOTES,
  CREDIT_PACKS,
  PLANS,
  PLUS_OVERAGE_PROMO,
  PRICING_BREADCRUMB_SCHEMA,
  PRICING_DESCRIPTION,
  PRICING_FAQ_ITEMS,
  PRICING_SOFTWARE_APPLICATION_SCHEMA,
  USE_CASE_CARDS,
} from "./pricing";

describe("pricing plans", () => {
  it("orders plans Plus, Pro, Team, Free with the known prices", () => {
    expect(PLANS.map((p) => p.id)).toEqual(["plus", "pro", "team", "free"]);

    const byId = Object.fromEntries(PLANS.map((p) => [p.id, p]));
    expect(byId.plus.monthlyPrice).toBe(9);
    expect(byId.plus.yearlyPrice).toBe(90);
    expect(byId.pro.monthlyPrice).toBe(29);
    expect(byId.pro.yearlyPrice).toBe(290);
    expect(byId.pro.badge).toBe("Most Popular");
    expect(byId.team.monthlyPrice).toBe(79);
    expect(byId.team.yearlyPrice).toBeNull();
    expect(byId.free.monthlyPrice).toBe(0);
    expect(byId.free.cta).toBe("Start free");
    expect(byId.plus.quota).toBe("1,000 credits per month");
    expect(byId.pro.quota).toBe("3,000 credits per month");
    expect(byId.team.quota).toBe("8,000 credits per month");
    expect(byId.free.quota).toBe("3 profile lookups per day");
  });

  it("uses the required CTA copy", () => {
    const ctaById = Object.fromEntries(PLANS.map((p) => [p.id, p.cta]));
    expect(ctaById).toEqual({
      plus: "Get Plus",
      pro: "Get Pro",
      team: "Get Team",
      free: "Start free",
    });
  });

  it("keeps the free tier honest about its daily limit and no-signup offer", () => {
    const free = PLANS.find((p) => p.id === "free");
    expect(free?.quota).toBe("3 profile lookups per day");
    expect(free?.features).toEqual([
      "3 lookups a day",
      "1 username per lookup",
      "No signup, no card",
    ]);
  });
});

describe("pricing comparison table", () => {
  it("includes every required feature row in order", () => {
    expect(COMPARISON_ROWS.map((r) => r.feature)).toEqual([
      "Daily / monthly lookup allowance",
      "Batch limit per run",
      "CSV export",
      "Tracked profiles",
      "History",
      "API",
      "Seats",
      "Monthly credits",
      "Price",
    ]);
  });

  it("fills in the confirmed plan limits in the comparison table", () => {
    const daily = COMPARISON_ROWS.find((r) => r.feature === "Daily / monthly lookup allowance");
    expect(daily).toMatchObject({
      plus: "Unlimited",
      pro: "Unlimited",
      team: "8,000 / month",
      free: "3 / day",
    });

    const batch = COMPARISON_ROWS.find((r) => r.feature === "Batch limit per run");
    expect(batch).toMatchObject({ plus: "50", pro: "500", team: "5,000", free: "—" });

    const tracking = COMPARISON_ROWS.find((r) => r.feature === "Tracked profiles");
    expect(tracking).toMatchObject({ plus: "—", pro: "20", team: "100", free: "—" });

    const api = COMPARISON_ROWS.find((r) => r.feature === "API");
    expect(api).toMatchObject({ plus: "—", pro: "—", team: "✓", free: "—" });

    const seats = COMPARISON_ROWS.find((r) => r.feature === "Seats");
    expect(seats).toMatchObject({ plus: "—", pro: "—", team: "5", free: "—" });

    const credits = COMPARISON_ROWS.find((r) => r.feature === "Monthly credits");
    expect(credits).toMatchObject({
      plus: "1,000 / month",
      pro: "3,000 / month",
      team: "8,000 / month",
      free: "3 / day",
    });

    const price = COMPARISON_ROWS.find((r) => r.feature === "Price");
    expect(price).toMatchObject({
      plus: "$9 / month",
      pro: "$29 / month",
      team: "$79 / month",
      free: "$0",
    });
  });
});

describe("pricing credit packs", () => {
  it("defines the two extra credit packs with their notes", () => {
    expect(CREDIT_PACKS).toEqual([
      { name: "Pack A", price: 9, credits: 1000 },
      { name: "Pack B", price: 19, credits: 2500 },
    ]);
    expect(CREDIT_PACK_NOTES).toEqual([
      "Valid for 12 months",
      "Can be combined with monthly credits",
      "Does not refresh monthly",
    ]);
  });

  it("reserves the Plus overage copy without triggering logic", () => {
    expect(PLUS_OVERAGE_PROMO).toEqual({
      message: "You've used 1,000 lookups this month.",
      actions: ["Upgrade to Pro", "Buy extra credits"],
    });
  });
});

describe("pricing FAQ single source", () => {
  it("defines exactly the six required questions in order", () => {
    expect(PRICING_FAQ_ITEMS.map((i) => i.question)).toEqual([
      "How much does ScanInsta cost?",
      "Is there a free plan?",
      "Do I need an account to pay?",
      "Can I cancel anytime?",
      "Do you offer refunds?",
      "What payment methods do you accept?",
    ]);
  });

  it("explains the free plan without login or card", () => {
    const freeFaq = PRICING_FAQ_ITEMS.find((i) => i.question === "Is there a free plan?");
    expect(freeFaq?.answer).toContain("3 profile lookups per day");
    expect(freeFaq?.answer).toContain("no login required");
    expect(freeFaq?.answer).toContain("no credit card required");
  });

  it("keeps all six visible FAQ entries identical to FAQPage JSON-LD", () => {
    const schema = buildPricingFaqPageSchema();
    expect(schema.mainEntity).toHaveLength(6);
    PRICING_FAQ_ITEMS.forEach((item, index) => {
      expect(schema.mainEntity[index].name).toBe(item.question);
      expect(schema.mainEntity[index].acceptedAnswer.text).toBe(item.answer);
    });
  });
});

describe("pricing structured data", () => {
  it("uses the specified SoftwareApplication AggregateOffer", () => {
    expect(PRICING_SOFTWARE_APPLICATION_SCHEMA.description).toBe(PRICING_DESCRIPTION);
    expect(PRICING_SOFTWARE_APPLICATION_SCHEMA.offers).toEqual({
      "@type": "AggregateOffer",
      lowPrice: "0",
      highPrice: "79",
      priceCurrency: "USD",
      offerCount: "4",
    });
    expect(JSON.stringify(PRICING_SOFTWARE_APPLICATION_SCHEMA)).not.toContain('"@type":"Offer"');
    expect(JSON.stringify(PRICING_SOFTWARE_APPLICATION_SCHEMA)).not.toContain('"price":"0"');
  });

  it("uses only Home and Pricing in the breadcrumb", () => {
    expect(PRICING_BREADCRUMB_SCHEMA.itemListElement).toEqual([
      { "@type": "ListItem", position: 1, name: "Home", item: "https://scaninsta.com/" },
      { "@type": "ListItem", position: 2, name: "Pricing", item: "https://scaninsta.com/pricing" },
    ]);
  });
});

describe("static pricing content", () => {
  it("lists all-plans-include and the three use cases", () => {
    expect(ALL_PLANS_INCLUDE).toEqual([
      "Public data only",
      "No app to install",
      "Runs in your browser",
    ]);
    expect(USE_CASE_CARDS.map((u) => u.plan)).toEqual([
      "Free",
      "Plus / Pro",
      "Team",
    ]);
  });
});
