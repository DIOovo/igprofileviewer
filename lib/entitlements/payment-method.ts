import type {
  BillingIdentity,
  EntitlementStore,
  PassReserveResult,
  ReserveResult,
  UsageEntry,
} from "./types";
import type { ViewerBillingMode } from "@/lib/types";

export type PaymentMethod = "credits" | "pass";

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function normalizePaymentMethod(value: unknown): PaymentMethod | null {
  if (value === undefined) return "credits";
  return value === "credits" || value === "pass" ? value : null;
}

export function normalizeViewerBillingMode(value: unknown): ViewerBillingMode | null {
  if (value === undefined) return "credits";
  return value === "free" || value === "credits" || value === "pass" ? value : null;
}

export function normalizePassOperationId(value: unknown): string | null {
  return typeof value === "string" && UUID_V4.test(value) ? value : null;
}

export async function reservePayment(options: {
  store: EntitlementStore;
  identity: BillingIdentity;
  paymentMethod: PaymentMethod;
  requestId: string;
  operationId: string | null;
  operation: UsageEntry["operation"];
  requestFingerprint: string;
  credits: number;
  story?: boolean;
}): Promise<ReserveResult | PassReserveResult> {
  if (options.paymentMethod === "pass") {
    if (options.identity.kind !== "account" || !options.operationId) {
      return { ok: false, reason: "no_pass" };
    }
    return options.store.reservePass(
      options.identity.accountId,
      options.operationId,
      options.operation,
      options.requestFingerprint,
    );
  }
  return options.story
    ? options.store.reserveStory(options.identity, options.requestId, options.credits)
    : options.store.reserve(options.identity, options.requestId, options.credits);
}

export function isPassReservationFailure(
  result: ReserveResult | PassReserveResult,
): result is Extract<PassReserveResult, { ok: false }> {
  return !result.ok && result.reason !== "limit_reached";
}
