import "server-only";

import type { AuthUser } from "@/lib/auth/types";
import type { PlanId } from "@/lib/entitlements/plans";
import type {
  CreditAllocation,
  Reservation,
  ReserveResult,
  UsageEntry,
} from "@/lib/entitlements/types";
import type { DatabaseClient } from "./index";

const PAID_PLANS = new Set<PlanId>(["plus", "pro", "team"]);

function allocations(value: unknown): CreditAllocation[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is CreditAllocation => {
    if (!item || typeof item !== "object") return false;
    const row = item as Record<string, unknown>;
    return typeof row.grantId === "string"
      && typeof row.credits === "number"
      && typeof row.expiresAt === "string";
  });
}

export async function reservePaidCredits(
  db: DatabaseClient,
  accountId: string,
  operationId: string,
  credits: number,
): Promise<ReserveResult> {
  try {
    const [row] = await db.query<{ reservation_id: string; allocations: unknown }>(
      "select reservation_id, allocations from public.reserve_profile_credits($1::uuid, $2::uuid, $3::integer)",
      [accountId, operationId, credits],
    );
    if (!row?.reservation_id) return { ok: false, reason: "limit_reached" };
    return {
      ok: true,
      reservation: {
        id: row.reservation_id,
        credits,
        allocations: allocations(row.allocations),
      },
    };
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    if (message.includes("INSUFFICIENT_CREDITS")) {
      return { ok: false, reason: "limit_reached" };
    }
    throw cause;
  }
}

export async function commitPaidReservation(db: DatabaseClient, reservation: Reservation) {
  await db.query("select public.commit_credit_reservation($1::uuid)", [reservation.id]);
}

export async function releasePaidReservation(db: DatabaseClient, reservation: Reservation) {
  await db.query("select public.release_credit_reservation($1::uuid)", [reservation.id]);
}

export async function insertUsage(db: DatabaseClient, entry: UsageEntry) {
  await db.query(
    `insert into public.usage_ledger (
      request_id, account_id, anonymous_identity_hash, username_hash, credits,
      operation, cache_hit, plan, grant_allocation, provider_call_performed,
      provider_credits_used, outcome
    ) values (
      $1::uuid, $2::uuid, $3, $4, $5::integer, $6, $7::boolean, $8,
      $9::jsonb, $10::boolean, $11::integer, $12
    )`,
    [
      entry.requestId,
      entry.accountId,
      entry.anonymousIdentityHash,
      entry.usernameHash,
      entry.credits,
      entry.operation,
      entry.cacheHit,
      entry.plan,
      JSON.stringify(entry.allocations),
      entry.providerCallPerformed,
      entry.providerCreditsUsed,
      entry.outcome,
    ],
  );
}

/**
 * Maps a Neon Auth user to the stable internal account. The same provider user
 * always resolves to the same app_users.id; email changes update the row in
 * place. Entitlements never key off the email — only app_users.id.
 */
export async function ensureAppUser(db: DatabaseClient, user: AuthUser): Promise<string> {
  const [row] = await db.query<{ id: string }>(
    `insert into public.app_users (auth_provider_user_id, email)
     values ($1, $2)
     on conflict (auth_provider_user_id) do update
       set email = excluded.email,
           updated_at = case
             when public.app_users.email is distinct from excluded.email then now()
             else public.app_users.updated_at
           end
     returning id`,
    [user.providerUserId, user.email],
  );
  if (!row?.id) throw new Error("Failed to resolve app user for authenticated session");
  return row.id;
}

export async function resolvePaidAccount(
  db: DatabaseClient,
  user: AuthUser,
  now = new Date(),
): Promise<{ accountId: string; plan: "plus" | "pro" | "team" } | null> {
  const accountId = await ensureAppUser(db, user);
  const [row] = await db.query<{
    plan: string | null;
    billing_period_start: string | Date | null;
    billing_period_end: string | Date | null;
  }>(
    `select e.plan, e.billing_period_start, e.billing_period_end
       from public.account_entitlements e
      where e.account_id = $1::uuid and e.status = 'active'`,
    [accountId],
  );
  if (!row || !row.plan || !PAID_PLANS.has(row.plan as PlanId)) return null;
  const startsAt = new Date(row.billing_period_start ?? Number.NaN).getTime();
  const endsAt = new Date(row.billing_period_end ?? Number.NaN).getTime();
  if (!Number.isFinite(startsAt) || !Number.isFinite(endsAt)) return null;
  if (startsAt > now.getTime() || endsAt <= now.getTime()) return null;
  return { accountId, plan: row.plan as "plus" | "pro" | "team" };
}
