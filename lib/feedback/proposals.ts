import "server-only";

import type { DatabaseClient } from "@/lib/db";
import { PLAN_LIMITS } from "@/lib/entitlements/plans";
import { FEATURE_REWARD_DAYS } from "./types";

export const FEATURE_REWARD_CREDITS = Math.floor(PLAN_LIMITS.plus.monthlyCredits * FEATURE_REWARD_DAYS / 30);

export function featureProposalsEnabled() {
  return process.env.NEXT_PUBLIC_LOOKUP_FEATURE_PROPOSALS_ENABLED === "true";
}

type FeatureProposal = {
  id: string;
  goal: string;
  blocker: string;
  created_at: string | Date;
  accepted_at: string | Date | null;
};

export function listAccountFeatureProposals(db: DatabaseClient, accountId: string) {
  return db.query<FeatureProposal & { reward_expires_at: string | Date | null }>(
    `select p.id, p.goal, p.blocker, p.created_at, p.accepted_at, g.expires_at as reward_expires_at
       from public.feature_proposals p
       left join public.credit_grants g
         on g.account_id = p.account_id and g.source = 'feature_reward' and g.external_reference = p.id::text
      where p.account_id = $1::uuid
      order by p.created_at desc, p.id desc
      limit 20`,
    [accountId],
  );
}

export function listInboxFeatureProposals(db: DatabaseClient) {
  return db.query<FeatureProposal & { accepted_by: string | null }>(
    `select id, goal, blocker, created_at, accepted_at, accepted_by
       from public.feature_proposals
      order by (accepted_at is not null), created_at desc, id desc
      limit 100`,
  );
}

export async function submitFeatureProposal(db: DatabaseClient, accountId: string, goal: string, blocker: string) {
  const [row] = await db.query<{ id: string }>(
    `insert into public.feature_proposals (account_id, goal, blocker)
     values ($1::uuid, $2, $3)
     on conflict (account_id, md5(goal), md5(blocker)) do nothing
     returning id`,
    [accountId, goal, blocker],
  );
  return row ? "submitted" : "already_submitted";
}

export async function acceptFeatureProposal(db: DatabaseClient, id: string, adminEmail: string) {
  // One statement: the winning review creates one expiring grant for its author.
  const [row] = await db.query<{ id: string }>(
    `with accepted as (
       update public.feature_proposals
          set accepted_at = statement_timestamp(), accepted_by = $2
        where id = $1::uuid and accepted_at is null
        returning id, account_id, accepted_at
     )
     insert into public.credit_grants (
       account_id, source, credits_total, credits_remaining, expires_at, external_reference
     )
     select account_id, 'feature_reward', $3::integer, $3::integer,
            accepted_at + ($4::integer * interval '24 hours'), id::text
       from accepted
     returning id`,
    [id, adminEmail, FEATURE_REWARD_CREDITS, FEATURE_REWARD_DAYS],
  );
  return Boolean(row);
}
