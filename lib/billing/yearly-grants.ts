import "server-only";

import type { DatabaseClient } from "@/lib/db";
import { monthlySlotFor, slotKey } from "./subscription-slots";

export interface YearlyGrantRunResult {
  /** Number of active yearly entitlements inspected. */
  processed: number;
  /** Number of current-slot monthly grants ensured (idempotent). */
  granted: number;
}

type YearlyEntitlementRow = {
  account_id: string;
  plan: string;
  billing_period_start: string;
  billing_period_end: string;
  external_subscription_ref: string | null;
};

/**
 * Ensures every active PLUS/PRO/TEAM yearly entitlement has exactly one monthly grant
 * for its *current* month-long slice. Reuses `create_monthly_credit_grant`, so a
 * re-run on an already-granted slice is a no-op via the grant table's
 * `(account_id, source, external_reference)` unique key.
 *
 * Monthly plans, credit-pack grants, and non-active entitlements are never
 * touched. Distinguishes yearly from monthly by the billing period span (yearly
 * spans ~12 months, monthly ~1 month).
 */
export async function runYearlyGrantScheduler(
  db: DatabaseClient,
  now: Date = new Date(),
): Promise<YearlyGrantRunResult> {
  const rows = await db.query<YearlyEntitlementRow>(
    `select account_id, plan, billing_period_start, billing_period_end, external_subscription_ref
       from public.account_entitlements
      where status = 'active'
        and plan in ('plus', 'pro', 'team')
        and billing_period_start <= $1::timestamptz
        and billing_period_end > $1::timestamptz
        and billing_period_end > billing_period_start + interval '11 months'`,
    [now.toISOString()],
  );

  let granted = 0;
  for (const row of rows) {
    if (!row.external_subscription_ref) continue;
    const annualStart = new Date(row.billing_period_start);
    const annualEnd = new Date(row.billing_period_end);
    const slot = monthlySlotFor(annualStart, annualEnd, now);
    if (!slot) continue;

    // Stable identity: subscription/order identifier + slice start. A random UUID
    // would let a re-run mint a second grant for the same month.
    const externalRef = `${row.external_subscription_ref}:${slotKey(slot.start)}`;
    await db.query(
      "select public.create_monthly_credit_grant($1::uuid, $2, $3::timestamptz, $4::timestamptz, $5)",
      [row.account_id, row.plan, slot.start.toISOString(), slot.end.toISOString(), externalRef],
    );
    granted += 1;
  }

  return { processed: rows.length, granted };
}
