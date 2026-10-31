import { site } from "./site";
import {
  CREDIT_PACKS as ENTITLEMENT_CREDIT_PACKS,
  PLAN_LIMITS,
} from "./entitlements/plans";

export type BillingPeriod = "monthly" | "yearly";

export const PRICING_DESCRIPTION =
  "Each viewer tool offers 1 free lookup per UTC day — Profile Viewer, Post Viewer, Story Viewer, Highlights Viewer, and Comment Viewer. Free lookups require ScanInsta sign-in. Paid plans add Credits, batch checks, CSV export and profile tracking — from $9/month.";

export const PRICING_DESCRIPTION_PAID =
  "Signed-in users get 1 free lookup per tool per UTC day. Paid plans add Credits, batch checks, CSV export and profile tracking — from $9/month.";

export interface PricingPlan {
  id: "plus" | "pro" | "team" | "free";
  name: string;
  tagline: string;
  monthlyPrice: number;
  /** Null means no annual price is defined for this plan. */
  yearlyPrice: number | null;
  cta: string;
  badge?: string;
  /** Benefit bullets shown on the plan card. */
  features: string[];
  /** Short allowance note shown at the bottom of each card. */
  quota: string;
}

/**
 * Pricing plans in the exact display order: Plus, Pro, Team, Free.
 * Prices, limits, tracking counts, seats, credits, and CTA copy match the
 * confirmed product specification and must not be changed here.
 */
export const PLANS: PricingPlan[] = [
  {
    id: "plus",
    name: "Plus",
    tagline: "For brands screening a handful of creators a week.",
    monthlyPrice: 9,
    yearlyPrice: 90,
    cta: "Get Plus",
    features: ["Single lookups use included monthly Credits", `Batch up to ${PLAN_LIMITS.plus.batchSize} usernames`, "CSV export"],
    quota: `${PLAN_LIMITS.plus.monthlyCredits.toLocaleString("en-US")} credits per month`,
  },
  {
    id: "pro",
    name: "Pro",
    tagline: "For MCNs and agencies running campaigns at scale.",
    monthlyPrice: 29,
    yearlyPrice: 290,
    cta: "Get Pro",
    badge: "Most Popular",
    features: [
      "Single lookups use included monthly Credits",
      `Batch up to ${PLAN_LIMITS.pro.batchSize} usernames`,
      `Track ${PLAN_LIMITS.pro.trackingProfiles} profiles`,
      "Priority processing",
      "CSV export",
      "Batch result package download",
    ],
    quota: `${PLAN_LIMITS.pro.monthlyCredits.toLocaleString("en-US")} credits per month`,
  },
  {
    id: "team",
    name: "Team",
    tagline: "For teams that plug profile data into their own stack.",
    monthlyPrice: 79,
    yearlyPrice: 790,
    cta: "Get Team",
    features: [
      `Batch up to ${PLAN_LIMITS.team.batchSize.toLocaleString("en-US")} usernames`,
      `Track ${PLAN_LIMITS.team.trackingProfiles} profiles`,
      "API access",
      `${PLAN_LIMITS.team.seats} seats`,
    ],
    quota: `${PLAN_LIMITS.team.monthlyCredits.toLocaleString("en-US")} credits per month`,
  },
  {
    id: "free",
    name: "Free",
    tagline: "For occasional checks of public Instagram accounts, posts and comments.",
    monthlyPrice: 0,
    yearlyPrice: 0,
    cta: "Start free",
    features: [
      "Profile Viewer — 1 free lookup/day",
      "Post Viewer — 1 free lookup/day",
      "Anonymous Story Viewer — 1 free lookup/day",
      "Highlights Viewer — 1 free list lookup/day",
      "Comment Viewer — 1 free first-page lookup/day",
      "No Instagram login required",
    ],
    quota: "1 free lookup per tool per UTC day · Requires ScanInsta sign-in",
  },
];

export interface ComparisonRow {
  feature: string;
  plus: string;
  pro: string;
  team: string;
  free: string;
}

/**
 * Feature comparison table. Column order is Plus, Pro, Team, Free.
 * A "—" means the plan does not include the feature. The "Monthly credits"
 * row covers paid-plan monthly credits only; the Free plan has no monthly
 * credits, so that cell reads "No monthly credits".
 */
export const COMPARISON_ROWS: ComparisonRow[] = [
  { feature: "Daily free lookups", plus: "1 per tool/day", pro: "1 per tool/day", team: "1 per tool/day", free: "1 per tool/day" },
  { feature: "Batch limit per run", plus: String(PLAN_LIMITS.plus.batchSize), pro: String(PLAN_LIMITS.pro.batchSize), team: PLAN_LIMITS.team.batchSize.toLocaleString("en-US"), free: "—" },
  { feature: "CSV export", plus: "✓", pro: "✓", team: "✓", free: "—" },
  { feature: "Tracked profiles", plus: "—", pro: String(PLAN_LIMITS.pro.trackingProfiles), team: String(PLAN_LIMITS.team.trackingProfiles), free: "—" },
  { feature: "API", plus: "—", pro: "—", team: PLAN_LIMITS.team.apiAccess ? "✓" : "—", free: "—" },
  { feature: "Seats", plus: "—", pro: "—", team: String(PLAN_LIMITS.team.seats), free: "—" },
  { feature: "Monthly credits", plus: `${PLAN_LIMITS.plus.monthlyCredits.toLocaleString("en-US")} / month`, pro: `${PLAN_LIMITS.pro.monthlyCredits.toLocaleString("en-US")} / month`, team: `${PLAN_LIMITS.team.monthlyCredits.toLocaleString("en-US")} / month`, free: "No monthly credits" },
  { feature: "Price", plus: "$9 / month", pro: "$29 / month", team: "$79 / month", free: "$0" },
];

export const ALL_PLANS_INCLUDE = [
  "Public data only",
  "No app to install",
  "Runs in your browser",
];

export interface CreditPack {
  name: string;
  price: number;
  credits: number;
}

export const CREDIT_PACKS: CreditPack[] = [
  { name: "Pack A", price: ENTITLEMENT_CREDIT_PACKS.pack_1000.priceUsd, credits: ENTITLEMENT_CREDIT_PACKS.pack_1000.credits },
  { name: "Pack B", price: ENTITLEMENT_CREDIT_PACKS.pack_2500.priceUsd, credits: ENTITLEMENT_CREDIT_PACKS.pack_2500.credits },
];

export const CREDIT_PACK_TAGLINE =
  "Subscriptions cover frequency. Credit packs cover extra capacity.";

export const CREDIT_PACK_NOTES = [
  "Valid for 12 months",
  "Can be combined with monthly credits",
  "Does not refresh monthly",
];

/**
 * Reserved copy for the Plus overage prompt. No UI or trigger logic is
 * implemented; Codex Phase B wires this up when a user exhausts their credits.
 */
export const PLUS_OVERAGE_PROMO = {
  message: `You've used ${PLAN_LIMITS.plus.monthlyCredits.toLocaleString("en-US")} lookups this month.`,
  actions: ["Upgrade to Pro", "Buy extra credits"],
} as const;

export interface UseCaseCard {
  scenario: string;
  plan: string;
}

const USE_CASE_CARDS_FREE_ON: UseCaseCard[] = [
  { scenario: "Occasional checks of public Instagram profiles, posts and stories", plan: "Free — 1 lookup per tool per day" },
  { scenario: "Brands screening a batch of candidates (50–500)", plan: "Plus / Pro" },
  { scenario: "MCN / agency bulk research, connected to your own system", plan: "Team" },
];

const USE_CASE_CARDS_FREE_OFF: UseCaseCard[] = [
  { scenario: "Occasional checks of public Instagram profiles, posts and stories", plan: "Free — sign in required" },
  { scenario: "Brands screening a batch of candidates (50–500)", plan: "Plus / Pro" },
  { scenario: "MCN / agency bulk research, connected to your own system", plan: "Team" },
];

export function getUseCaseCards(freeTierEnabled: boolean): UseCaseCard[] {
  return freeTierEnabled ? USE_CASE_CARDS_FREE_ON : USE_CASE_CARDS_FREE_OFF;
}

/** @deprecated Use getUseCaseCards(freeTierEnabled) for gated rendering. */
export const USE_CASE_CARDS: UseCaseCard[] = USE_CASE_CARDS_FREE_ON;

export interface PricingFaqItem {
  question: string;
  answer: string;
}

/**
 * Single source of truth for the Pricing FAQ. Visible FAQ renders from this,
 * and FAQPage JSON-LD is generated from the same list.
 */
export const PRICING_FAQ_ITEMS: PricingFaqItem[] = [
  {
    question: "How much does ScanInsta cost?",
    answer:
      "Each viewer tool — Profile Viewer, Post Viewer, Anonymous Story Viewer, Highlights Viewer, and Comment Viewer — offers 1 free lookup per UTC day after signing in to ScanInsta. Plus costs $9 per month or $90 per year and includes 1,000 credits per month. Pro costs $29 per month or $290 per year and includes 3,000 credits per month. Team costs $79 per month or $790 per year and includes 8,000 credits per month. Extra credit packs cost $9 for 1,000 credits or $19 for 2,500 credits.",
  },
  {
    question: "Is there a free plan?",
    answer:
      "Yes. After signing in to ScanInsta, you get one free lookup per tool per UTC day across Profile Viewer, Post Viewer, Highlights Viewer, Anonymous Story Viewer, and Comment Viewer. The free Highlights lookup covers the list only. The free Comment Viewer lookup covers the first available comment page. Additional lookups use Credits. Credit pack prices are listed in the Credit Packs section above.",
  },
  {
    question: "How are Anonymous Story Viewer lookups charged?",
    answer:
      "A Story lookup checks one public account's currently active Stories. Browsing all Stories returned by that lookup does not use additional lookups. Paid Story lookups with active Stories use 5 credits. If no active Stories are found, paid accounts are not charged for that Story lookup.",
  },
  {
    question: "Do I need an account to pay?",
    answer:
      "Free daily lookups require signing in to ScanInsta. You must sign in before buying a paid plan or credit pack so the purchase is linked to your ScanInsta account and remains available when you sign in on another device.",
  },
  {
    question: "Can I cancel anytime?",
    answer: `Yes. You can manage and cancel your subscription through Waffo's Buyer Portal using the link in your payment confirmation email. Cancellation stops future renewals, and your paid access continues until the end of the current billing period. Waffo asks you to cancel at least 48 hours before your next renewal. For assistance, contact ${site.email}.`,
  },
  {
    question: "Do you offer refunds?",
    answer: `Yes. You can submit a refund request directly through Waffo's Buyer Portal using the link in your payment confirmation email. ScanInsta's refund terms generally ask for requests within 7 days of purchase, including unused Credit Packs and eligible billing or service issues. Requests are reviewed under the applicable refund policies; approved refunds are returned to the original payment method. For assistance, contact ${site.email}.`,
  },
  {
    question: "What payment methods do you accept?",
    answer: `Payments are processed through Waffo Checkout. The payment methods available to you are shown on the hosted checkout page and may vary by location, device, order type, currency, and eligibility. For payment questions, email ${site.email}.`,
  },
  {
    question: "How do per-tool free lookups work?",
    answer:
      "Each viewer tool — Profile Viewer, Post Viewer, Anonymous Story Viewer, Highlights Viewer, and Comment Viewer — has its own independent free allowance of 1 lookup per UTC day. Using your free lookup in one tool does not affect the free allowance in another tool. Free lookups require ScanInsta sign-in. After the daily free lookup is used, additional lookups use Credits. Credit pack prices are listed in the Credit Packs section above.",
  },
];

const PRICING_FAQ_PAID_ANSWERS: Record<string, string> = {
  "How much does ScanInsta cost?":
    "Signed-in users get 1 free lookup per tool per UTC day. Plus costs $9 per month or $90 per year and includes 1,000 credits per month. Pro costs $29 per month or $290 per year and includes 3,000 credits per month. Team costs $79 per month or $790 per year and includes 8,000 credits per month. Extra credit packs cost $9 for 1,000 credits or $19 for 2,500 credits.",
  "Is there a free plan?":
    "Yes. After signing in to ScanInsta, you get one free lookup per tool per UTC day across Profile Viewer, Post Viewer, Highlights Viewer, Anonymous Story Viewer, and Comment Viewer. The free Highlights lookup covers the list only. The free Comment Viewer lookup covers the first available comment page. Additional lookups use Credits. Credit pack prices are listed in the Credit Packs section above.",
  "Do I need an account to pay?":
    "You must sign in before buying a paid plan or credit pack so the purchase is linked to your ScanInsta account and remains available when you sign in on another device.",
  "How do per-tool free lookups work?":
    "Each viewer tool has its own independent free allowance of 1 lookup per UTC day. Free lookups require ScanInsta sign-in. After the daily free lookup is used, additional lookups use Credits. Credit pack prices are listed in the Credit Packs section above.",
};

export function getPricingFaqItems(freeTierEnabled: boolean): PricingFaqItem[] {
  if (freeTierEnabled) return PRICING_FAQ_ITEMS;
  return PRICING_FAQ_ITEMS
    .map((item) => {
      const paidAnswer = PRICING_FAQ_PAID_ANSWERS[item.question];
      return paidAnswer ? { ...item, answer: paidAnswer } : item;
    });
}

export function buildPricingFaqPageSchema(freeTierEnabled = true) {
  const items = getPricingFaqItems(freeTierEnabled);
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };
}

export function buildPricingSoftwareApplicationSchema(freeTierEnabled: boolean) {
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: site.name,
    url: `${site.url}/pricing`,
    applicationCategory: "UtilitiesApplication",
    operatingSystem: "Any",
    description: freeTierEnabled ? PRICING_DESCRIPTION : PRICING_DESCRIPTION_PAID,
    offers: {
      "@type": "AggregateOffer",
      lowPrice: "0",
      highPrice: "79",
      priceCurrency: "USD",
      offerCount: "4",
    },
  };
}

export const PRICING_BREADCRUMB_SCHEMA = {
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: [
    {
      "@type": "ListItem",
      position: 1,
      name: "Home",
      item: `${site.url}/`,
    },
    {
      "@type": "ListItem",
      position: 2,
      name: "Pricing",
      item: `${site.url}/pricing`,
    },
  ],
};
