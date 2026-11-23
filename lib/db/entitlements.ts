import "server-only";

import type { AuthUser } from "@/lib/auth/types";
import type { PlanId } from "@/lib/entitlements/plans";
import type {
  CreditAllocation,
  HighlightPassClaimResult,
  PassReserveResult,
  Reservation,
  ReserveResult,
  UsageEntry,
} from "@/lib/entitlements/types";
import { isUsageOperation } from "@/lib/entitlements/types";
import type { DatabaseClient } from "./index";

const PAID_PLANS = new Set<PlanId>(["plus", "pro", "team"]);
const ENTITLEMENT_STATUSES = new Set(["active", "paused", "canceled", "expired"] as const);

export interface ActiveCreditPack {
  type: "pack_1000" | "pack_2500";
  amount: number;
  creditsRemaining: number;
  expiresAt: Date;
}

export interface AccountOverview {
  plan: PlanId;
  subscriptionStatus: "active" | "paused" | "canceled" | "expired" | null;
  planIsGift: boolean;
  rewardExpiresAt: Date | null;
  creditsRemaining: number;
  passesRemaining: number;
  activeCreditPacks: ActiveCreditPack[];
}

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

export async function reserveOneTimePass(
  db: DatabaseClient,
  accountId: string,
  operationId: string,
  operation: UsageEntry["operation"],
  requestFingerprint: string,
): Promise<PassReserveResult> {
  const [row] = await db.query<{
    reservation_id: string | null;
    lease_token: string | null;
    outcome: "reserved" | "no_pass" | "in_progress" | "already_committed";
  }>(
    `select reservation_id, lease_token, outcome
       from public.reserve_one_time_pass($1::uuid, $2::uuid, $3, $4)`,
    [accountId, operationId, operation, requestFingerprint],
  );
  if (row?.outcome === "reserved" && row.reservation_id && row.lease_token) {
    return {
      ok: true,
      reservation: {
        id: row.reservation_id,
        credits: 0,
        allocations: [],
        paymentMethod: "pass",
        leaseToken: row.lease_token,
      },
    };
  }
  if (row?.outcome === "in_progress") {
    return { ok: false, reason: "operation_in_progress" };
  }
  if (row?.outcome === "already_committed") {
    return { ok: false, reason: "already_committed" };
  }
  return { ok: false, reason: "no_pass" };
}

export async function commitOneTimePass(db: DatabaseClient, reservation: Reservation) {
  if (!reservation.leaseToken) throw new Error("PASS_LEASE_MISSING");
  const [row] = await db.query<{ committed: boolean }>(
    "select public.commit_one_time_pass($1::uuid, $2::uuid) as committed",
    [reservation.id, reservation.leaseToken],
  );
  if (row?.committed !== true) throw new Error("PASS_COMMIT_REJECTED");
}

export async function prepareHighlightsPass(
  db: DatabaseClient,
  reservation: Reservation,
  allowedFingerprints: string[],
) {
  if (!reservation.leaseToken) throw new Error("PASS_LEASE_MISSING");
  const [row] = await db.query<{ prepared: boolean }>(
    "select public.prepare_highlights_pass($1::uuid, $2::uuid, $3::text[]) as prepared",
    [reservation.id, reservation.leaseToken, allowedFingerprints],
  );
  if (row?.prepared !== true) throw new Error("HIGHLIGHTS_PASS_PREPARE_REJECTED");
}

export async function claimHighlightDetailPass(
  db: DatabaseClient,
  accountId: string,
  operationId: string,
  listFingerprint: string,
  highlightFingerprint: string,
): Promise<HighlightPassClaimResult> {
  const [row] = await db.query<{
    reservation_id: string | null;
    lease_token: string | null;
    outcome: "reserved" | "already_committed" | "in_progress" | "different_detail" | "expired" | "unauthorized";
  }>(
    `select reservation_id, lease_token, outcome
       from public.claim_highlight_detail_pass($1::uuid, $2::uuid, $3, $4)`,
    [accountId, operationId, listFingerprint, highlightFingerprint],
  );
  if (row?.outcome === "reserved" && row.reservation_id && row.lease_token) {
    return {
      ok: true,
      replay: false,
      reservation: {
        id: row.reservation_id,
        credits: 0,
        allocations: [],
        paymentMethod: "pass",
        leaseToken: row.lease_token,
      },
    };
  }
  if (row?.outcome === "already_committed" && row.reservation_id) {
    return {
      ok: true,
      replay: true,
      reservation: {
        id: row.reservation_id,
        credits: 0,
        allocations: [],
        paymentMethod: "pass",
      },
    };
  }
  if (row?.outcome === "in_progress") {
    return { ok: false, reason: "operation_in_progress" };
  }
  if (
    row?.outcome === "different_detail"
    || row?.outcome === "expired"
    || row?.outcome === "unauthorized"
  ) {
    return { ok: false, reason: row.outcome };
  }
  return { ok: false, reason: "unauthorized" };
}

export async function releaseOneTimePass(db: DatabaseClient, reservation: Reservation) {
  if (!reservation.leaseToken) throw new Error("PASS_LEASE_MISSING");
  await db.query(
    "select public.release_one_time_pass($1::uuid, $2::uuid)",
    [reservation.id, reservation.leaseToken],
  );
}

export async function insertUsage(db: DatabaseClient, entry: UsageEntry) {
  if (!isUsageOperation(entry.operation)) {
    throw new Error("INVALID_USAGE_OPERATION");
  }
  await db.query(
    `insert into public.usage_ledger (
      request_id, account_id, anonymous_identity_hash, username_hash, credits,
      operation, cache_hit, plan, grant_allocation, provider_call_performed,
      provider_credits_used, outcome
    ) values (
      $1::uuid, $2::uuid, $3, $4, $5::integer, $6, $7::boolean, $8,
      $9::jsonb, $10::boolean, $11::integer, $12
    ) on conflict (request_id) do nothing`,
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

/**
 * Atomically grants the account's lifetime welcome Pass. PostgreSQL uses a
 * deterministic unique source key, so repeated and concurrent calls are safe.
 */
export async function grantLoginWelcomePass(
  db: DatabaseClient,
  accountId: string,
): Promise<boolean> {
  const [row] = await db.query<{ granted: boolean }>(
    "select public.grant_login_welcome_pass($1::uuid) as granted",
    [accountId],
  );
  return row?.granted === true;
}

/**
 * Reads the account-facing entitlement and balance without exposing provider,
 * billing, or grant identifiers. Available credits use the same eligibility
 * rule as reservation: a positive balance on a grant that has not expired.
 */
export async function getAccountOverview(
  db: DatabaseClient,
  accountId: string,
  now = new Date(),
): Promise<AccountOverview> {
  const [entitlements, balances, passes, packs] = await Promise.all([
    db.query<{ plan: string; status: string; current_period: boolean }>(
      `select plan, status,
              billing_period_start <= $2::timestamptz and billing_period_end > $2::timestamptz as current_period
         from public.account_entitlements
        where account_id = $1::uuid
        limit 1`,
      [accountId, now.toISOString()],
    ),
    db.query<{ credits_remaining: number; reward_expires_at: string | Date | null }>(
      `select coalesce(sum(credits_remaining) filter (where credits_remaining > 0), 0)::integer as credits_remaining,
              max(expires_at) filter (where source = 'feature_reward') as reward_expires_at
         from public.credit_grants
        where account_id = $1::uuid
          and expires_at > $2::timestamptz
          and (credits_remaining > 0 or source = 'feature_reward')`,
      [accountId, now.toISOString()],
    ),
    db.query<{ passes_remaining: number }>(
      "select public.one_time_pass_balance($1::uuid) as passes_remaining",
      [accountId],
    ),
    db.query<{
      source: string;
      credits_total: number;
      credits_remaining: number;
      expires_at: string | Date;
    }>(
      `select source, credits_total, credits_remaining, expires_at
         from public.credit_grants
        where account_id = $1::uuid
          and source in ('pack_1000', 'pack_2500')
          and credits_remaining > 0
          and expires_at > $2::timestamptz
        order by expires_at asc, created_at asc, id asc`,
      [accountId, now.toISOString()],
    ),
  ]);

  const entitlement = entitlements[0];
  const plan = entitlement && PAID_PLANS.has(entitlement.plan as PlanId)
    ? entitlement.plan as Exclude<PlanId, "free">
    : "free";
  const subscriptionStatus = entitlement
    && ENTITLEMENT_STATUSES.has(entitlement.status as AccountOverview["subscriptionStatus"] & string)
    ? entitlement.status as NonNullable<AccountOverview["subscriptionStatus"]>
    : null;
  const rewardExpiry = balances[0]?.reward_expires_at;
  const rewardExpiresAt = rewardExpiry ? new Date(rewardExpiry) : null;
  const hasCurrentSubscription = plan !== "free" && subscriptionStatus === "active" && entitlement?.current_period;
  const planIsGift = Boolean(rewardExpiresAt && !hasCurrentSubscription);

  return {
    plan: planIsGift ? "plus" : plan,
    subscriptionStatus,
    planIsGift,
    rewardExpiresAt,
    creditsRemaining: Number(balances[0]?.credits_remaining ?? 0),
    passesRemaining: Number(passes[0]?.passes_remaining ?? 0),
    activeCreditPacks: packs.flatMap((pack) => {
      if (pack.source !== "pack_1000" && pack.source !== "pack_2500") return [];
      const expiresAt = new Date(pack.expires_at);
      if (!Number.isFinite(expiresAt.getTime())) return [];
      return [{
        type: pack.source,
        amount: Number(pack.credits_total),
        creditsRemaining: Number(pack.credits_remaining),
        expiresAt,
      }];
    }),
  };
}

export async function resolvePaidAccount(
  db: DatabaseClient,
  user: AuthUser,
  now = new Date(),
): Promise<{ accountId: string; plan: "plus" | "pro" | "team" } | null> {
  const accountId = await ensureAppUser(db, user);
  const [row] = await db.query<{ plan: string }>(
    `select e.plan, 0 as priority
       from public.account_entitlements e
      where e.account_id = $1::uuid and e.status = 'active'
        and e.billing_period_start <= $2::timestamptz and e.billing_period_end > $2::timestamptz
     union all
     select 'plus', 1
       from public.credit_grants
      where account_id = $1::uuid and source = 'feature_reward'
        and created_at <= $2::timestamptz and expires_at > $2::timestamptz
     order by priority
     limit 1`,
    [accountId, now.toISOString()],
  );
  if (!row || !row.plan || !PAID_PLANS.has(row.plan as PlanId)) return null;
  return { accountId, plan: row.plan as "plus" | "pro" | "team" };
}

export async function hasAvailableCreditPacks(
  db: DatabaseClient,
  user: AuthUser,
  now = new Date(),
): Promise<boolean> {
  const accountId = await ensureAppUser(db, user);
  const [row] = await db.query<{ total: number }>(
    `select coalesce(sum(credits_remaining), 0)::integer as total
       from public.credit_grants
      where account_id = $1::uuid
        and credits_remaining > 0
        and expires_at > $2::timestamptz`,
    [accountId, now.toISOString()],
  );
  return Number(row?.total ?? 0) > 0;
}
