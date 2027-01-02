import { formatBillingPrice, getBillingPrice, type Currency } from "@/lib/currency";
import { CREDIT_PACKS } from "@/lib/entitlements/plans";
import { PAID_VIEWER_CREDIT_COST, type PaidViewerTool } from "@/lib/entitlements/viewer-costs";

const PACKS = [
  { sku: "credits_1000", ...CREDIT_PACKS.pack_1000 },
  { sku: "credits_2500", ...CREDIT_PACKS.pack_2500 },
] as const;

export function getLookupCreditOffer(tool: PaidViewerTool, currency: Currency) {
  const pack = PACKS.reduce((best, candidate) =>
    getBillingPrice(candidate.sku, currency) * best.credits < getBillingPrice(best.sku, currency) * candidate.credits
      ? candidate : best,
  );
  return {
    sku: pack.sku,
    credits: pack.credits,
    validityMonths: pack.validityMonths,
    price: formatBillingPrice(pack.sku, currency),
    count: Math.floor(pack.credits / PAID_VIEWER_CREDIT_COST[tool]),
  };
}
