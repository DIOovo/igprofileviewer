import "server-only";

import { getCurrentUser } from "@/lib/auth/server";
import { createDatabaseFromEnv } from "@/lib/db";
import {
  ensureAppUser,
  hasAvailableCreditPacks,
  resolvePaidAccount,
} from "@/lib/db/entitlements";
import type { BillingIdentity } from "./types";

export async function resolveBillingIdentity(
  anonymousIdentityHash: string,
  paymentMethod: "credits" | "pass" = "credits",
): Promise<BillingIdentity> {
  const authUser = await getCurrentUser();
  if (!authUser) {
    return { kind: "anonymous", identityHash: anonymousIdentityHash, plan: "free" };
  }

  const db = createDatabaseFromEnv();
  if (!db) throw new Error("Paid entitlement database is not configured");
  const paidAccount = await resolvePaidAccount(db, authUser);
  if (paidAccount) {
    return {
      kind: "account",
      accountId: paidAccount.accountId,
      plan: paidAccount.plan,
    };
  }

  if (paymentMethod === "pass") {
    const accountId = await ensureAppUser(db, authUser);
    return { kind: "account", accountId, plan: "free" };
  }

  if (await hasAvailableCreditPacks(db, authUser)) {
    const accountId = await ensureAppUser(db, authUser);
    return { kind: "account", accountId, plan: "free" };
  }

  return { kind: "anonymous", identityHash: anonymousIdentityHash, plan: "free" };
}

/** Resolves a signed-in user to an account even when no paid entitlement exists. */
export async function resolveAuthenticatedBillingIdentity(): Promise<
  Extract<BillingIdentity, { kind: "account" }> | null
> {
  const authUser = await getCurrentUser();
  if (!authUser) return null;

  const db = createDatabaseFromEnv();
  if (!db) throw new Error("Paid entitlement database is not configured");
  const paidAccount = await resolvePaidAccount(db, authUser);
  if (paidAccount) {
    return {
      kind: "account",
      accountId: paidAccount.accountId,
      plan: paidAccount.plan,
    };
  }

  return {
    kind: "account",
    accountId: await ensureAppUser(db, authUser),
    plan: "free",
  };
}
