import "server-only";
import type { DatabaseClient } from "@/lib/db";
import { appendPage, compareSnapshots, type ListKind, type SnapshotState } from "./model";
import { fetchTrackerStep, TrackerProviderError } from "./socialcrawl";
import { claimTrackerBudget } from "./budget";

export interface StoredSnapshot {
  id: string; username: string; kind: ListKind; state: SnapshotState;
  created_at: string; updated_at: string; lease: string | null; step_id: string;
}
export async function publicSnapshot(db: DatabaseClient, accountId: string, row: StoredSnapshot, reused = false) {
  const [previous] = await db.query<{ state: SnapshotState }>(
    `select state from public.follower_tracker_snapshots where account_id=$1::uuid
     and username=$2 and kind=$3 and id<>$4::uuid and created_at<$5::timestamptz
     and state->>'status'='complete' order by created_at desc limit 1`,
    [accountId,row.username,row.kind,row.id,row.created_at],
  );
  // Never expose opaque provider cursors, account IDs, lease tokens or allocations.
  const { cursor: _cursor, cursors: _cursors, ...state } = row.state;
  return { id: row.id, username: row.username, kind: row.kind, state,
    changes: compareSnapshots(previous?.state ?? null,row.state), reused,
    nextRefreshAt: ["complete","incomplete"].includes(row.state.status)
      ? new Date(Date.parse(row.updated_at)+86400000).toISOString() : null };
}
export async function runTrackerStep(
  db: DatabaseClient,
  input: { accountId: string; id: string; username: string; kind: ListKind; page: number; plan: string; targetHash: string },
  provider = fetchTrackerStep,
  budget = claimTrackerBudget,
) {
  const [claim] = await db.query<{ result: { replay: boolean; snapshot: StoredSnapshot } }>(
    "select public.claim_follower_tracker_step($1::uuid,$2::uuid,$3,$4,$5,$6,$7) as result",
    [input.accountId,input.id,input.username,input.kind,input.page,input.plan,input.targetHash],
  );
  if (!claim?.result?.snapshot) throw new Error("INVALID_STATE");
  const row = claim.result.snapshot;
  if (claim.result.replay) return publicSnapshot(db,input.accountId,row,true);
  let result;
  let called=false;
  try {
    if(!(await budget(row.state.pages===0?15:10))) throw new TrackerProviderError("PROVIDER_BUDGET_REACHED",0);
    called=true;
    result = await provider(row.username,row.kind,row.state.cursor,row.step_id,row.state.pages===0);
  } catch (error) {
    const credits = error instanceof TrackerProviderError ? error.creditsUsed : null;
    await db.query("select public.finish_follower_tracker_step($1::uuid,$2::uuid,$3::uuid,false,$4::jsonb,$5,$6)",
      [input.accountId,row.id,row.lease,JSON.stringify(row.state),credits,called]);
    throw error;
  }
  // Persist results, ledger and credit commit together. If persistence is
  // uncertain, do NOT release: retry reads the state, or lease recovery refunds.
  const state = appendPage({ ...row.state, report: result.report ?? row.state.report },result.page,row.kind,new Date().toISOString());
  await db.query("select public.finish_follower_tracker_step($1::uuid,$2::uuid,$3::uuid,true,$4::jsonb,$5,$6)",
    [input.accountId,row.id,row.lease,JSON.stringify(state),result.credits,true]);
  return publicSnapshot(db,input.accountId,{...row,state,updated_at:new Date().toISOString()});
}
