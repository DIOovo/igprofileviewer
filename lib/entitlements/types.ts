import type { PlanId } from "./plans";

export type BillingIdentity =
  | { kind: "anonymous"; identityHash: string; plan: "free" }
  | { kind: "account"; accountId: string; plan: Exclude<PlanId, "free"> };

export interface CreditAllocation {
  grantId: string;
  credits: number;
  expiresAt: string;
}

export type Reservation = {
  id: string;
  credits: number;
  allocations: CreditAllocation[];
};

export type ReserveResult =
  | { ok: true; reservation: Reservation }
  | { ok: false; reason: "limit_reached" };

export interface UsageEntry {
  requestId: string;
  accountId: string | null;
  anonymousIdentityHash: string | null;
  usernameHash: string;
  credits: number;
  operation:
    | "profile_lookup"
    | "post_lookup"
    | "highlights_list_lookup"
    | "highlight_detail_lookup"
    | "story_lookup";
  cacheHit: boolean;
  plan: PlanId;
  allocations: CreditAllocation[];
  providerCallPerformed: boolean;
  providerCreditsUsed: number | null;
  outcome: "success" | "business_error" | "provider_error" | "limit_reached";
}

export interface EntitlementStore {
  claimTurnstileToken(tokenHash: string): Promise<boolean>;
  incrementBaseRate(identityHash: string): Promise<number>;
  reserve(identity: BillingIdentity, requestId: string, credits: number): Promise<ReserveResult>;
  reserveStory(identity: BillingIdentity, requestId: string, credits: number): Promise<ReserveResult>;
  commit(reservation: Reservation): Promise<void>;
  release(reservation: Reservation): Promise<void>;
  recordUsage(entry: UsageEntry): Promise<void>;
}

export const USAGE_OPERATIONS = [
  "profile_lookup",
  "post_lookup",
  "highlights_list_lookup",
  "highlight_detail_lookup",
  "story_lookup",
] as const satisfies readonly UsageEntry["operation"][];

export function isUsageOperation(value: unknown): value is UsageEntry["operation"] {
  return typeof value === "string" && (USAGE_OPERATIONS as readonly string[]).includes(value);
}
