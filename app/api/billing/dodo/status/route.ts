import "server-only";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/server";
import { createDatabaseFromEnv } from "@/lib/db";
import { ensureAppUser } from "@/lib/db/entitlements";

export async function GET(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "AUTH_REQUIRED" }, { status: 401, headers });
  const intentId = new URL(request.url).searchParams.get("intentId");
  if (!intentId || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(intentId)) {
    return NextResponse.json({ error: "INVALID_INTENT" }, { status: 400, headers });
  }
  const db = createDatabaseFromEnv();
  if (!db) return NextResponse.json({ error: "UNAVAILABLE" }, { status: 503, headers });
  try {
    const accountId = await ensureAppUser(db, user);
    const [row] = await db.query<{ confirmed: boolean }>(
      `select exists(select 1 from public.dodo_payment_fulfillments
       where account_id=$1::uuid and intent_id=$2::uuid) as confirmed`, [accountId, intentId],
    );
    // Confirmation requires atomic database fulfillment for this user's intent.
    return NextResponse.json({ confirmed: row?.confirmed === true }, { headers });
  } catch {
    return NextResponse.json({ error: "UNAVAILABLE" }, { status: 503, headers });
  }
}
