import type { BillingSku } from "@/lib/billing/products";
import { isAnalyticsExcluded, PVUV_EVENT_MAP, trackPvuv } from "@/lib/pvuv/client";

/**
 * Client-side Plausible event tracking for key navigation, tool, and checkout
 * interactions.
 *
 * The Plausible script is already loaded once in the root layout (with a queue
 * shim so calls before load are buffered), so this module only wraps
 * `window.plausible(...)` and never loads the script again.
 */

export const TRACKING_EVENTS = {
  uiClick: "UI: Click",
  pricingClick: "Pricing: Click",
  loginRequired: "Checkout: Login Required",
  opened: "Checkout: Opened",
  failed: "Checkout: Failed",
  purchaseComplete: "Purchase: Complete",
  loginClick: "Auth: Login Click",
  profileSubmit: "Profile: Submit",
  profileLoginRequired: "Profile: Login Required",
  profileSignInShown: "Profile: Sign-in Shown",
  profileSignInEmailStarted: "Profile: Sign-in Email Started",
  profileSignInDismissed: "Profile: Sign-in Dismissed",
  profileLoginReturn: "Profile: Login Return",
  profileRequestStarted: "Profile: Request Started",
  profileSuccess: "Profile: Success",
  profileFailed: "Profile: Failed",
  profileFreeLimitReached: "Profile: Free Limit Reached",
  quotaUpgradeShown: "Quota: Upgrade Shown",
  quotaUpgradeClicked: "Quota: Upgrade Clicked",
} as const;

export type CheckoutPlan =
  | "plus"
  | "pro"
  | "team"
  | "pass_1"
  | "credits_1000"
  | "credits_2500";

export type CheckoutBilling = "monthly" | "yearly" | "one_time";

export type CheckoutEventSource = "pricing" | "account" | "quota_offer";

export type LoginEventSource = "header" | "mobile_menu";

const SKU_TO_PLAN: Record<BillingSku, CheckoutPlan> = {
  plus_monthly: "plus",
  plus_yearly: "plus",
  pro_monthly: "pro",
  pro_yearly: "pro",
  team_monthly: "team",
  team_yearly: "team",
  credits_1000: "credits_1000",
  credits_2500: "credits_2500",
  pass_1: "pass_1",
};

const SKU_TO_BILLING: Record<BillingSku, CheckoutBilling> = {
  plus_monthly: "monthly",
  plus_yearly: "yearly",
  pro_monthly: "monthly",
  pro_yearly: "yearly",
  team_monthly: "monthly",
  team_yearly: "yearly",
  credits_1000: "one_time",
  credits_2500: "one_time",
  pass_1: "one_time",
};

export function skuToPlan(sku: BillingSku): CheckoutPlan {
  return SKU_TO_PLAN[sku];
}

export function skuToBilling(sku: BillingSku): CheckoutBilling {
  return SKU_TO_BILLING[sku];
}

type PlausibleProps = Record<string, string | number | boolean>;

declare global {
  interface Window {
    plausible?: (
      eventName: string,
      options?: { props?: PlausibleProps },
    ) => void;
  }
}

/**
 * Sends a Plausible custom event. Analytics failure must never block a
 * purchase, so any missing script or thrown error is swallowed silently.
 */
export function trackPlausible(
  eventName: string,
  props?: PlausibleProps,
): void {
  if (typeof window === "undefined" || isAnalyticsExcluded()) return;
  // Purchase is intentionally absent: PVUV receives verified server payments,
  // never a second purchase inferred from the browser's return page.
  const pvuvName = PVUV_EVENT_MAP[eventName];
  if (pvuvName) trackPvuv(pvuvName, props);
  const plausible = window.plausible;
  if (typeof plausible !== "function") return;
  try {
    plausible(eventName, props ? { props } : undefined);
  } catch {
    // Ignore — analytics is best-effort and must not interfere with checkout.
  }
}
