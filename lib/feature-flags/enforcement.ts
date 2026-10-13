import "server-only";
import { isFreeTierEnabled } from "@/lib/feature-flags";
import type { BillingIdentity } from "@/lib/entitlements/types";

export async function isFreeTierBlocked(identity: BillingIdentity): Promise<boolean> {
  if (identity.kind === "account") return false;
  return !(await isFreeTierEnabled());
}
