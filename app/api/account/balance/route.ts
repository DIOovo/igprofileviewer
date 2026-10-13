import "server-only";

import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/server";
import { createDatabaseFromEnv } from "@/lib/db";
import { ensureAppUser } from "@/lib/db/entitlements";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: { code: "AUTH_REQUIRED" } }, { status: 401 });
  }

  const db = createDatabaseFromEnv();
  if (!db) {
    return NextResponse.json({ error: { code: "DB_UNAVAILABLE" } }, { status: 500 });
  }

  let accountId: string;
  try {
    accountId = await ensureAppUser(db, user);
  } catch {
    return NextResponse.json({ error: { code: "ACCOUNT_NOT_FOUND" } }, { status: 500 });
  }

  const rows = await db.query<{ credits_remaining: number }>(
    `select coalesce(sum(credits_remaining), 0)::integer as credits_remaining
       from public.credit_grants
      where account_id = $1::uuid
        and credits_remaining > 0
        and expires_at > $2::timestamptz`,
    [accountId, new Date().toISOString()],
  );

  return NextResponse.json({ creditsRemaining: rows[0].credits_remaining });
}
