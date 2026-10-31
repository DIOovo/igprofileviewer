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
  PRICING_DESCRIPTION_PAID,
  PRICING_FAQ_ITEMS,
  buildPricingSoftwareApplicationSchema,
  getPricingFaqItems,
  getUseCaseCards,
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
    expect(byId.team.yearlyPrice).toBe(790);
    expect(byId.free.monthlyPrice).toBe(0);
    expect(byId.free.cta).toBe("Start free");
    expect(byId.plus.quota).toBe("1,000 credits per month");
    expect(byId.pro.quota).toBe("3,000 credits per month");
    expect(byId.team.quota).toBe("8,000 credits per month");
    expect(byId.free.quota).toBe(
      "1 free lookup per tool per UTC day · Requires ScanInsta sign-in",
    );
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
    expect(free?.quota).toBe(
      "1 free lookup per tool per UTC day · Requires ScanInsta sign-in",
    );
    expect(free?.features).toEqual([
      "Profile Viewer — 1 free lookup/day",
      "Post Viewer — 1 free lookup/day",
      "Anonymous Story Viewer — 1 free lookup/day",
      "Highlights Viewer — 1 free list lookup/day",
      "Comment Viewer — 1 free first-page lookup/day",
      "No Instagram login required",
    ]);
  });
});

describe("pricing comparison table", () => {
  it("includes every required feature row in order", () => {
    expect(COMPARISON_ROWS.map((r) => r.feature)).toEqual([
      "Daily free lookups",
      "Batch limit per run",
      "CSV export",
      "Tracked profiles",
      "API",
      "Seats",
      "Monthly credits",
      "Price",
    ]);
  });

  it("fills in the confirmed plan limits in the comparison table", () => {
    const dailyFree = COMPARISON_ROWS.find((r) => r.feature === "Daily free lookups");
    expect(dailyFree).toMatchObject({
      plus: "1 per tool/day",
      pro: "1 per tool/day",
      team: "1 per tool/day",
      free: "1 per tool/day",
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
      free: "No monthly credits",
    });

    const price = COMPARISON_ROWS.find((r) => r.feature === "Price");
    expect(price).toMatchObject({
      plus: "$9 / month",
      pro: "$29 / month",
      team: "$79 / month",
      free: "$0",
    });
  });

  it("keeps the free plan out of the monthly credits row", () => {
    const credits = COMPARISON_ROWS.find((r) => r.feature === "Monthly credits");
    expect(credits?.free).toBe("No monthly credits");
    expect(credits?.free).not.toMatch(/\d/);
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
  it("defines the live pricing questions in order", () => {
    expect(PRICING_FAQ_ITEMS.map((i) => i.question)).toEqual([
      "How much does ScanInsta cost?",
      "Is there a free plan?",
      "How are Anonymous Story Viewer lookups charged?",
      "Do I need an account to pay?",
      "Can I cancel anytime?",
      "Do you offer refunds?",
      "What payment methods do you accept?",
      "How do per-tool free lookups work?",
    ]);
  });

  it("explains the per-tool daily free lookup and currency-neutral Credits option", () => {
    const freeFaq = PRICING_FAQ_ITEMS.find((i) => i.question === "Is there a free plan?");
    expect(freeFaq?.answer).toContain("After signing in to ScanInsta");
    expect(freeFaq?.answer).toContain("one free lookup per tool per UTC day");
    expect(freeFaq?.answer).toContain(
      "Profile Viewer, Post Viewer, Highlights Viewer, Anonymous Story Viewer, and Comment Viewer",
    );
    expect(freeFaq?.answer).toContain("free Highlights lookup covers the list only");
    expect(freeFaq?.answer).toContain(
      "free Comment Viewer lookup covers the first available comment page",
    );
    expect(freeFaq?.answer).toContain("Additional lookups use Credits");
    expect(freeFaq?.answer).toContain("Credit pack prices are listed in the Credit Packs section above");
    expect(freeFaq?.answer).not.toContain("$9");
    expect(freeFaq?.answer).not.toContain("One-Time Pass");
  });

  it("documents active and empty Story accounting without provider language", () => {
    const storyFaq = PRICING_FAQ_ITEMS.find((i) => i.question === "How are Anonymous Story Viewer lookups charged?");
    expect(storyFaq?.answer).toContain("active Stories use 5 credits");
    expect(storyFaq?.answer).toContain("not charged");
    expect(storyFaq?.answer).not.toMatch(/SocialCrawl|provider|upstream/i);
  });

  it("lists the live plan and credit-pack prices and allowances", () => {
    const costFaq = PRICING_FAQ_ITEMS.find((i) => i.question === "How much does ScanInsta cost?");
    expect(costFaq?.answer).toContain("Plus costs $9 per month or $90 per year");
    expect(costFaq?.answer).toContain("1,000 credits per month");
    expect(costFaq?.answer).toContain("Pro costs $29 per month or $290 per year");
    expect(costFaq?.answer).toContain("3,000 credits per month");
    expect(costFaq?.answer).toContain("Team costs $79 per month");
    expect(costFaq?.answer).toContain("or $790 per year");
    expect(costFaq?.answer).toContain("8,000 credits per month");
    expect(costFaq?.answer).toContain("$9 for 1,000 credits or $19 for 2,500 credits");
  });

  it("describes the account requirement for paid purchases", () => {
    const accountFaq = PRICING_FAQ_ITEMS.find((i) => i.question === "Do I need an account to pay?");
    expect(accountFaq?.answer).toContain("must sign in");
    expect(accountFaq?.answer).toContain("paid plan or credit pack");
    expect(accountFaq?.answer).toContain("another device");
  });

  it("states Waffo self-service cancellation, refunds, and checkout", () => {
    const cancellationFaq = PRICING_FAQ_ITEMS.find((i) => i.question === "Can I cancel anytime?");
    const refundFaq = PRICING_FAQ_ITEMS.find((i) => i.question === "Do you offer refunds?");
    const paymentFaq = PRICING_FAQ_ITEMS.find((i) => i.question === "What payment methods do you accept?");

    expect(cancellationFaq?.answer).toContain("Waffo's Buyer Portal");
    expect(cancellationFaq?.answer).toContain("payment confirmation email");
    expect(cancellationFaq?.answer).toContain("48 hours before your next renewal");
    expect(cancellationFaq?.answer).toContain("until the end of the current billing period");
    expect(cancellationFaq?.answer).not.toContain("does not currently provide");
    expect(refundFaq?.answer).toContain("Waffo's Buyer Portal");
    expect(refundFaq?.answer).toContain("within 7 days of purchase");
    expect(refundFaq?.answer).toContain("unused Credit Packs");
    expect(refundFaq?.answer).toContain("original payment method");
    expect(refundFaq?.answer).not.toContain("not currently published");
    expect(refundFaq?.answer).not.toContain("in-app refund request flow");
    expect(paymentFaq?.answer).toContain("processed through Waffo Checkout");
    expect(paymentFaq?.answer).toContain("shown on the hosted checkout page");
  });

  it("contains no pre-launch paid-plan language", () => {
    const answers = PRICING_FAQ_ITEMS.map((item) => item.answer).join("\n");
    expect(answers).not.toMatch(
      /paid (?:subscriptions|plans).*(?:available yet|go live)/i,
    );
  });

  it("keeps all visible FAQ entries identical to FAQPage JSON-LD", () => {
    const schema = buildPricingFaqPageSchema(true);
    expect(schema.mainEntity).toHaveLength(8);
    PRICING_FAQ_ITEMS.forEach((item, index) => {
      expect(schema.mainEntity[index].name).toBe(item.question);
      expect(schema.mainEntity[index].acceptedAnswer.text).toBe(item.answer);
    });
  });

  it("keeps the unified per-tool free FAQ in JSON-LD when the standard free tier is disabled", () => {
    const schema = buildPricingFaqPageSchema(false);
    expect(schema.mainEntity).toHaveLength(8);
    const freeItem = schema.mainEntity.find(
      (item: { name: string }) => item.name === "Is there a free plan?",
    );
    expect(freeItem?.acceptedAnswer.text).toContain(
      "one free lookup per tool per UTC day",
    );
  });
});

describe("pricing structured data", () => {
  it("uses the specified SoftwareApplication AggregateOffer", () => {
    const schema = buildPricingSoftwareApplicationSchema(true);
    expect(schema.description).toBe(PRICING_DESCRIPTION);
    expect(schema.offers).toEqual({
      "@type": "AggregateOffer",
      lowPrice: "0",
      highPrice: "79",
      priceCurrency: "USD",
      offerCount: "4",
    });
    expect(JSON.stringify(schema)).not.toContain('"@type":"Offer"');
    expect(JSON.stringify(schema)).not.toContain('"price":"0"');
  });

  it("switches SoftwareApplication description and offers when free tier is disabled", () => {
    const schema = buildPricingSoftwareApplicationSchema(false);
    expect(schema.description).toBe(PRICING_DESCRIPTION_PAID);
    expect(schema.offers).toEqual({
      "@type": "AggregateOffer",
      lowPrice: "0",
      highPrice: "79",
      priceCurrency: "USD",
      offerCount: "4",
    });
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
      "Free — 1 lookup per tool per day",
      "Plus / Pro",
      "Team",
    ]);
  });
});

describe("getUseCaseCards", () => {
  it("returns Free recommendation when free tier is enabled", () => {
    const cards = getUseCaseCards(true);
    expect(cards).toHaveLength(3);
    expect(cards[0].plan).toBe("Free — 1 lookup per tool per day");
    expect(cards[0].scenario).toBe("Occasional checks of public Instagram profiles, posts and stories");
  });

  it("keeps the independent Comment Viewer Free recommendation when the standard free tier is disabled", () => {
    const cards = getUseCaseCards(false);
    expect(cards).toHaveLength(3);
    expect(cards[0].plan).toBe("Free — sign in required");
    expect(cards[0].scenario).toBe("Occasional checks of public Instagram profiles, posts and stories");
    expect(cards[1].plan).toBe("Plus / Pro");
    expect(cards[2].plan).toBe("Team");
  });
});

describe("getPricingFaqItems", () => {
  it("returns all 8 items when free tier is enabled", () => {
    const items = getPricingFaqItems(true);
    expect(items).toHaveLength(8);
    expect(items).toEqual(PRICING_FAQ_ITEMS);
  });

  it("keeps the unified per-tool free FAQ and removes disabled standard-tool claims", () => {
    const items = getPricingFaqItems(false);
    expect(items).toHaveLength(8);

    const freeItem = items.find((i) => i.question === "Is there a free plan?");
    expect(freeItem?.answer).toContain("After signing in to ScanInsta");
    expect(freeItem?.answer).toContain("one free lookup per tool per UTC day");
    expect(freeItem?.answer).toContain("Additional lookups use Credits");
    expect(freeItem?.answer).toContain("Credit pack prices are listed in the Credit Packs section above");
    expect(freeItem?.answer).not.toContain("$9");
    expect(freeItem?.answer).not.toContain("One-Time Pass");
    expect(freeItem?.answer).not.toContain("3 standard free lookups");

    const costItem = items.find((i) => i.question === "How much does ScanInsta cost?");
    expect(costItem?.answer).not.toContain("free plan");
    expect(costItem?.answer).toContain("Plus costs $9");
    expect(costItem?.answer).toContain("Team costs $79");

    const accountItem = items.find((i) => i.question === "Do I need an account to pay?");
    expect(accountItem?.answer).not.toContain("free plan does not require");
    expect(accountItem?.answer).toContain("must sign in");
    expect(accountItem?.answer).toContain("paid plan or credit pack");
  });

  it("keeps non-free FAQ answers unchanged when disabled", () => {
    const items = getPricingFaqItems(false);
    const storyItem = items.find((i) => i.question === "How are Anonymous Story Viewer lookups charged?");
    const original = PRICING_FAQ_ITEMS.find((i) => i.question === "How are Anonymous Story Viewer lookups charged?");
    expect(storyItem?.answer).toBe(original?.answer);
  });

  it("produces JSON-LD that matches the visible FAQ items", () => {
    const items = getPricingFaqItems(false);
    const schema = buildPricingFaqPageSchema(false);
    expect(schema.mainEntity).toHaveLength(items.length);
    items.forEach((item, index) => {
      expect(schema.mainEntity[index].name).toBe(item.question);
      expect(schema.mainEntity[index].acceptedAnswer.text).toBe(item.answer);
    });
  });
});
