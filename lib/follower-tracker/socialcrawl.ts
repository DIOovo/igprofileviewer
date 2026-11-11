import "server-only";
import { createHash } from "node:crypto";
import type { ListKind, Member, Report } from "./model";

type Obj = Record<string, unknown>;
const object = (v: unknown): Obj => v && typeof v === "object" && !Array.isArray(v) ? v as Obj : {};
const number = (v: unknown) => typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null;
const string = (v: unknown) => typeof v === "string" && v.trim() ? v : null;
const link = (v: unknown) => {
  try { const u = new URL(String(v)); return u.protocol === "https:" && ["instagram.com","www.instagram.com"].includes(u.hostname) ? u.href : null; }
  catch { return null; }
};
export class TrackerProviderError extends Error {
  constructor(public code: string, public creditsUsed: number | null = 0) { super(code); }
}
export function endpointKey(operation: string, endpoint: string) {
  const h = createHash("sha256").update(operation + ":" + endpoint).digest("hex");
  return `${h.slice(0,8)}-${h.slice(8,12)}-4${h.slice(13,16)}-a${h.slice(17,20)}-${h.slice(20,32)}`;
}
export async function requestTrackerEndpoint(path: string, params: Record<string,string>, operation: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ data: Obj; pagination: Obj; credits: number | null }> {
  const key = process.env.SOCIALCRAWL_API_KEY?.trim();
  if (!key) throw new TrackerProviderError("CONFIGURATION_ERROR", 0);
  const url = new URL(`https://www.socialcrawl.dev/v1/instagram/${path}`);
  for (const [k,v] of Object.entries(params)) url.searchParams.set(k,v);
  url.searchParams.set("judgments","off");
  let response: Response;
  try {
    response = await fetchImpl(url, {
      headers: { "x-api-key": key, "Idempotency-Key": endpointKey(operation,path), Accept: "application/json" },
      signal: AbortSignal.timeout(20_000), cache: "no-store",
    });
  } catch { throw new TrackerProviderError("UPSTREAM_UNAVAILABLE",null); }
  const payload = object(await response.json().catch(() => null));
  const credits = number(payload.credits_used);
  if (!response.ok || payload.success !== true) {
    throw new TrackerProviderError(response.status === 429 ? "RATE_LIMITED" : response.status === 404 ? "NOT_FOUND" : "UPSTREAM_UNAVAILABLE", credits);
  }
  return { data: object(payload.data), pagination: object(payload.pagination), credits };
}
export function parseReport(data: Obj): Report {
  const p = object(data.profile), c = object(data.computed);
  if (p.private === true) throw new TrackerProviderError("PRIVATE_ACCOUNT");
  if (typeof p.username !== "string" || !p.username || p.private !== false) throw new TrackerProviderError("UPSTREAM_INVALID_RESPONSE");
  const posts = Array.isArray(data.posts) ? data.posts : [];
  return {
    username: p.username, followers: number(p.followers), following: number(p.following), postsCount: number(p.posts_count),
    sampledPosts: posts.length, engagementRate: number(c.avg_engagement_rate_by_followers),
    postsPerWeek: number(c.posts_per_week), windowDays: number(c.cadence_window_days),
    topPost: link(object(c.top_post).url),
    recentPosts: posts.slice(0,12).map(value => { const p = object(object(value).post), e = object(p.engagement);
      return { url: link(p.url), likes: number(e.likes), comments: number(e.comments) }; }),
  };
}
export function parseList(data: Obj, pagination: Obj) {
  if (!Array.isArray(data.items) || data.items.length>100 || typeof pagination.has_more !== "boolean"
    || (pagination.has_more && (typeof pagination.next_cursor !== "string" || !pagination.next_cursor || pagination.next_cursor.length > 10000))) {
    throw new TrackerProviderError("UPSTREAM_INVALID_RESPONSE");
  }
  const members: Member[] = data.items.map(value => {
    const a = object(object(value).author);
    if ((typeof a.id !== "string" && !(typeof a.id === "number" && Number.isSafeInteger(a.id) && a.id>=0)) || !String(a.id)
      || typeof a.username !== "string" || !/^[\w.]{1,30}$/.test(a.username)) throw new TrackerProviderError("UPSTREAM_INVALID_RESPONSE");
    return { id: String(a.id), username: a.username, name: string(a.display_name) };
  });
  return {
    members, total: number(data.total),
    cursor: pagination.has_more ? String(pagination.next_cursor) : null,
    warnings: [
      ...(Array.isArray(data._warnings) ? data._warnings.map(() => "provider_warning") : []),
      ...(typeof data.dropped === "number" && data.dropped > 0 ? ["rows_dropped"] : []),
    ],
  };
}
export async function fetchTrackerStep(username: string, kind: ListKind, cursor: string | null,
  operation: string, needsReport: boolean, fetchImpl: typeof fetch = fetch,
) {
  let credits: number | null = 0;
  try {
    const overview = needsReport
      ? await requestTrackerEndpoint("profile/full", { handle: username, posts: "12", max_credits: "5" },operation,fetchImpl)
      : null;
    credits = overview?.credits ?? (needsReport ? null : 0);
    const report = overview ? parseReport(overview.data) : null;
    if (report && report.username.toLowerCase() !== username) throw new TrackerProviderError("UPSTREAM_INVALID_RESPONSE");
    const response = await requestTrackerEndpoint(kind, {
      handle: username, coverage: "full", max_pages: "1", max_credits: "10",
      ...(cursor ? { cursor } : {}),
    },operation,fetchImpl);
    credits = credits === null || response.credits === null ? null : credits + response.credits;
    return { report, page: parseList(response.data,response.pagination), credits };
  } catch (error) {
    if (error instanceof TrackerProviderError) {
      error.creditsUsed = credits === null || error.creditsUsed === null ? null : credits + error.creditsUsed;
    }
    throw error;
  }
}
