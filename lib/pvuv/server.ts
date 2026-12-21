import "server-only";
import { createHash } from "node:crypto";
import type { DatabaseClient } from "@/lib/db";

export interface PvuvEvent {
  name: string; id: string; user_id?: string; visitor_id?: string;
  revenue?: number; currency?: string; ts?: number;
  props?: Record<string, string | number | boolean>;
}

export function eventId(kind: string, ...parts: string[]) {
  return `${kind}-${createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 48)}`;
}

export function excludedUser(email?: string | null, providerId?: string) {
  const normalized = email?.trim().toLowerCase() ?? "";
  const list = `${process.env.PVUV_EXCLUDED_EMAILS ?? ""},${process.env.ADMIN_EMAILS ?? ""}`
    .split(",").map((value) => value.trim().toLowerCase()).filter(Boolean);
  return /^(e2e|test)\+/.test(normalized) || list.includes(normalized)
    || (process.env.WAFFO_PASS_TEST_USER_IDS ?? "").split(",").map((s) => s.trim()).includes(providerId ?? "__none__");
}

export async function isInternalAnalyticsAccount(db: DatabaseClient, accountId: string): Promise<boolean> {
  const [account] = await db.query<{ analytics_internal: boolean }>(
    "select analytics_internal from public.app_users where id = $1::uuid",
    [accountId],
  );
  return account?.analytics_internal === true;
}

export function visitorId(request: Request) {
  const value = request.headers.get("cookie")?.match(/(?:^|;\s*)_pv_id=([^;]+)/)?.[1];
  return value && /^[A-Za-z0-9_-]{4,128}$/.test(value) ? value : undefined;
}

export function pvuvEnabled() {
  return process.env.SCANINSTA_DEPLOYMENT_ENV !== "preview"
    && Boolean(process.env.PVUV_SITE && process.env.PVUV_INGEST_TOKEN)
    && (!process.env.VERCEL_ENV || process.env.VERCEL_ENV === "production");
}

export async function pvuvEvent(event: PvuvEvent): Promise<boolean> {
  if (!pvuvEnabled() || (!event.user_id && !event.visitor_id)) return false;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(`https://api.pvuv.ai/v1/sites/${process.env.PVUV_SITE}/events`, {
        method: "POST", headers: { authorization: `Bearer ${process.env.PVUV_INGEST_TOKEN}`, "content-type": "application/json" },
        body: JSON.stringify({ events: [event] }), signal: AbortSignal.timeout(1500), cache: "no-store",
      });
      if (response.ok) {
        const result = await response.json() as { accepted?: number; duplicate?: number; rejected?: unknown[] };
        if ((result.accepted ?? 0) + (result.duplicate ?? 0) > 0 && !result.rejected?.length) return true;
      }
      if (response.status >= 400 && response.status < 500 && response.status !== 429) break;
    } catch { /* Retry with the identical id; payment fulfillment stays successful. */ }
  }
  console.error("[pvuv] event delivery failed", { event: event.name, id: event.id });
  return false;
}
