export type PlanId = "free" | "plus" | "pro" | "team";

export interface PlanLimit {
  dailyLookups: number | null;
  monthlyCredits: number | null;
  batchSize: number;
  trackingProfiles: number;
  apiAccess: boolean;
  seats: number;
}

export const PLAN_LIMITS = {
  free: {
    dailyLookups: 3,
    monthlyCredits: null,
    batchSize: 1,
    trackingProfiles: 0,
    apiAccess: false,
    seats: 1,
  },
  plus: {
    dailyLookups: null,
    monthlyCredits: 1_000,
    batchSize: 50,
    trackingProfiles: 0,
    apiAccess: false,
    seats: 1,
  },
  pro: {
    dailyLookups: null,
    monthlyCredits: 3_000,
    batchSize: 500,
    trackingProfiles: 20,
    apiAccess: false,
    seats: 1,
  },
  team: {
    dailyLookups: null,
    monthlyCredits: 8_000,
    batchSize: 5_000,
    trackingProfiles: 100,
    apiAccess: true,
    seats: 5,
  },
} as const satisfies Readonly<Record<PlanId, Readonly<PlanLimit>>>;

export const CREDIT_PACKS = {
  pack_1000: { credits: 1_000, priceUsd: 9, validityMonths: 12 },
  pack_2500: { credits: 2_500, priceUsd: 19, validityMonths: 12 },
} as const;

export function paidCreditLimit(plan: Exclude<PlanId, "free">): number {
  return PLAN_LIMITS[plan].monthlyCredits;
}

export function nextUpgradePlan(plan: Exclude<PlanId, "free">): "pro" | "team" | null {
  if (plan === "plus") return "pro";
  if (plan === "pro") return "team";
  return null;
}
