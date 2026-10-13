import { NextResponse } from "next/server";
import { createDatabaseFromEnv } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = createDatabaseFromEnv();
  if (!db) {
    return NextResponse.json({ freeTierEnabled: false, error: "DATABASE_URL_NOT_SET" });
  }
  try {
    const [row] = await db.query<{ enabled: boolean }>(
      `SELECT enabled FROM public.site_feature_flags WHERE key = $1`,
      ["free_tier_enabled"],
    );
    return NextResponse.json({ freeTierEnabled: row?.enabled ?? false, hasDb: true, hasRow: !!row });
  } catch (err) {
    return NextResponse.json({
      freeTierEnabled: false,
      error: "QUERY_FAILED",
      message: err instanceof Error ? err.message : String(err),
    });
  }
}
