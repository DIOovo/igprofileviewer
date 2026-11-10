import "server-only";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/server";
import { createDatabaseFromEnv } from "@/lib/db";
import { ensureAppUser } from "@/lib/db/entitlements";
import { claimPurchaseConversion, PURCHASE_INTENT_RE } from "@/lib/billing/purchase-conversion";
import { skuToBilling, skuToPlan } from "@/lib/tracking";

export async function POST(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers });
  if (request.headers.get("origin") !== new URL(request.url).origin) return reply({ state: "forbidden" }, 403);
  const user = await getCurrentUser();
  if (!user) return reply({ state: "unauthenticated" }, 401);
  const body = await request.json().catch(() => null);
  if (!body || (body.provider !== "dodo" && body.provider !== "waffo")
    || typeof body.intentId !== "string" || !PURCHASE_INTENT_RE.test(body.intentId)) {
    return reply({ state: "invalid" }, 400);
  }
  const db = createDatabaseFromEnv();
  if (!db) return reply({ state: "unavailable" }, 503);
  try {
    const accountId = await ensureAppUser(db, user);
    const result = await claimPurchaseConversion(db, body.provider, accountId, body.intentId);
    return reply(result.state === "ready" ? {
      state: "ready",
      props: { provider: body.provider, plan: skuToPlan(result.sku), billing: skuToBilling(result.sku) },
    } : result);
  } catch {
    return reply({ state: "unavailable" }, 503);
  }
}
