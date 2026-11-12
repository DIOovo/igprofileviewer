import type { BillingSku } from "@/lib/billing/products";
import type { Currency } from "@/lib/currency";
import type { ToolReturnTo } from "@/lib/auth/paths";

export const PASS_CHECKOUT_INTENT_KEY = "scaninsta:pass-checkout-intent";
export const PASS_CHECKOUT_CONFIRMATION_KEY = "scaninsta:pass-checkout-confirmation";

const UUID_V4_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_AGE_MS = 30 * 60 * 1000;

export interface PassCheckoutIntent {
  version: 1;
  sku: BillingSku;
  currency: Currency;
  intentId: string;
  returnTo: ToolReturnTo;
  createdAt: number;
}

export interface PassCheckoutConfirmation {
  version: 1;
  intentId: string;
  passesBefore: number | null;
  returnTo: ToolReturnTo;
  createdAt: number;
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? value as Record<string, unknown> : null;
}

function current(value: unknown): value is number {
  if (typeof value !== "number" || !Number.isFinite(value)) return false;
  const age = Date.now() - value;
  return age >= 0 && age <= MAX_AGE_MS;
}

export function parsePassCheckoutIntent(value: string | null): PassCheckoutIntent | null {
  if (!value) return null;
  try {
    const parsed = record(JSON.parse(value));
    if (
      parsed?.version !== 1
      || !(["pass_1", "plus_monthly", "plus_yearly", "pro_monthly", "pro_yearly", "team_monthly", "team_yearly", "credits_1000", "credits_2500"] as unknown[]).includes(parsed.sku)
      || (parsed.currency !== "USD" && parsed.currency !== "EUR")
      || typeof parsed.intentId !== "string"
      || !UUID_V4_RE.test(parsed.intentId)
      || typeof parsed.returnTo !== "string"
      || !current(parsed.createdAt)
    ) return null;
    return parsed as unknown as PassCheckoutIntent;
  } catch {
    return null;
  }
}

export function parsePassCheckoutConfirmation(value: string | null): PassCheckoutConfirmation | null {
  if (!value) return null;
  try {
    const parsed = record(JSON.parse(value));
    if (
      parsed?.version !== 1
      || typeof parsed.intentId !== "string"
      || !UUID_V4_RE.test(parsed.intentId)
      || (parsed.passesBefore !== null && (
        typeof parsed.passesBefore !== "number" || parsed.passesBefore < 0
      ))
      || typeof parsed.returnTo !== "string"
      || !current(parsed.createdAt)
    ) return null;
    return parsed as unknown as PassCheckoutConfirmation;
  } catch {
    return null;
  }
}
