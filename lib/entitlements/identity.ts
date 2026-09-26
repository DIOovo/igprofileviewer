import "server-only";

import { getCurrentUser } from "@/lib/auth/server";
import { createDatabaseFromEnv } from "@/lib/db";
import { resolvePaidAccount } from "@/lib/db/entitlements";
import type { BillingIdentity } from "./types";

export async function resolveBillingIdentity(
  anonymousIdentityHash: string,
): Promise<BillingIdentity> {
  const authUser = await getCurrentUser();
  if (!authUser) {
    return { kind: "anonymous", identityHash: anonymousIdentityHash, plan: "free" };
  }

  const db = createDatabaseFromEnv();
  if (!db) throw new Error("Paid entitlement database is not configured");
  const paidAccount = await resolvePaidAccount(db, authUser);
  if (!paidAccount) {
    return { kind: "anonymous", identityHash: anonymousIdentityHash, plan: "free" };
  }
  return {
    kind: "account",
    accountId: paidAccount.accountId,
    plan: paidAccount.plan,
  };
}
