import "server-only";
import { createHash } from "node:crypto";
import { createEntitlementStoreFromEnv } from "@/lib/entitlements/store";

export function normalizedEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email) ? email : null;
}

export async function publicFormBody(request: Request): Promise<Record<string, unknown> | null> {
  if (request.headers.get("origin") !== new URL(request.url).origin) return null;
  if (Number(request.headers.get("content-length") ?? 0) > 2048) return null;
  try {
    const raw = await request.text();
    if (raw.length > 2048) return null;
    const body: unknown = JSON.parse(raw);
    return body && typeof body === "object" && !Array.isArray(body) ? body as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

export async function allowPublicForm(request: Request, form: string, limit: number, dimension?: string): Promise<boolean> {
  const store = createEntitlementStoreFromEnv();
  if (!store) throw new Error("RATE_LIMIT_UNAVAILABLE");
  const ip = request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const key = createHash("sha256").update(JSON.stringify([form, dimension ?? ip])).digest("hex");
  return (await store.incrementBaseRate(key)) <= limit;
}
