import type { PlanId } from "./plans";
import type { ViewerTool } from "@/lib/types";

export type BillingIdentity =
  | { kind: "anonymous"; identityHash: string; plan: "free" }
  | { kind: "account"; accountId: string; plan: PlanId };

export interface CreditAllocation {
  grantId: string;
  credits: number;
  expiresAt: string;
}

export type Reservation = {
  id: string;
  credits: number;
  allocations: CreditAllocation[];
  paymentMethod?: "credits" | "pass";
  leaseToken?: string;
};

export type ReserveResult =
  | { ok: true; reservation: Reservation }
  | { ok: false; reason: "limit_reached" };

export type PassReserveResult =
  | { ok: true; reservation: Reservation }
  | { ok: false; reason: "no_pass" | "operation_in_progress" | "already_committed" };

export type HighlightPassClaimResult =
  | { ok: true; reservation: Reservation; replay: boolean }
  | {
      ok: false;
      reason: "operation_in_progress" | "different_detail" | "expired" | "unauthorized";
    };

export type CommentFreeAttemptReservation = {
  accountKey: string;
  ipKey: string;
  requestId: string;
};

export type CommentFreeAttemptResult =
  | { ok: true; reservation: CommentFreeAttemptReservation }
  | { ok: false; reason: "account_limit" | "ip_limit" | "in_progress" };

export type FreeLookupTool = ViewerTool | "tagged";

export type ViewerFreeAttemptReservation = {
  accountKey: string;
  ipKey: string;
  requestId: string;
  tool: FreeLookupTool;
  campaignReservationKey?: string;
  feedbackBonusKey?: string;
  pendingKeys?: [string, string];
};

export type ViewerFreeAttemptResult =
  | { ok: true; reservation: ViewerFreeAttemptReservation }
  | { ok: false; reason: "account_limit" | "ip_limit" | "in_progress" };

export interface UsageEntry {
  requestId: string;
  accountId: string | null;
  anonymousIdentityHash: string | null;
  usernameHash: string;
  credits: number;
  operation:
    | "profile_lookup"
    | "post_lookup"
    | "post_comments_lookup"
    | "follower_tracker_lookup"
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
  claimCommentFreeAttempt(
    accountId: string,
    identityHash: string,
    requestId: string,
  ): Promise<CommentFreeAttemptResult>;
  releaseCommentFreeAttempt(reservation: CommentFreeAttemptReservation): Promise<void>;
  claimCommentFreeProviderCall(limit: number): Promise<boolean>;
  claimChatgptFreeAttempt?(identityHash: string, ipHash: string, requestId: string, limit?: 1 | 3): Promise<ViewerFreeAttemptResult>;
  getChatgptFreeRemaining?(identityHash: string, ipHash: string, limit?: 1 | 3): Promise<number>;
  claimViewerFreeAttempt(
    accountId: string,
    identityHash: string,
    tool: FreeLookupTool,
    requestId: string,
  ): Promise<ViewerFreeAttemptResult>;
  finishViewerFreeAttempt(reservation: ViewerFreeAttemptReservation): Promise<void>;
  releaseViewerFreeAttempt(reservation: ViewerFreeAttemptReservation): Promise<void>;
  claimViewerFreeProviderCall(limit: number, chromeProfileLimit?: number): Promise<boolean>;
  reserve(identity: BillingIdentity, requestId: string, credits: number): Promise<ReserveResult>;
  reserveStory(identity: BillingIdentity, requestId: string, credits: number): Promise<ReserveResult>;
  reservePass(
    accountId: string,
    operationId: string,
    operation: UsageEntry["operation"],
    requestFingerprint: string,
  ): Promise<PassReserveResult>;
  prepareHighlightsPass(
    reservation: Reservation,
    allowedFingerprints: string[],
  ): Promise<void>;
  claimHighlightPass(
    accountId: string,
    operationId: string,
    listFingerprint: string,
    highlightFingerprint: string,
  ): Promise<HighlightPassClaimResult>;
  commit(reservation: Reservation): Promise<void>;
  release(reservation: Reservation): Promise<void>;
  recordUsage(entry: UsageEntry): Promise<void>;
}

export const USAGE_OPERATIONS = [
  "profile_lookup",
  "post_lookup",
  "post_comments_lookup",
  "follower_tracker_lookup",
  "highlights_list_lookup",
  "highlight_detail_lookup",
  "story_lookup",
] as const satisfies readonly UsageEntry["operation"][];

export function isUsageOperation(value: unknown): value is UsageEntry["operation"] {
  return typeof value === "string" && (USAGE_OPERATIONS as readonly string[]).includes(value);
}
