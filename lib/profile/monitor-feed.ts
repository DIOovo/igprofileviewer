import "server-only";

import { normalizeInstagramPostUrl } from "@/lib/post/url";
import { normalizeInstagramUsername } from "./username";

interface FeedPost {
  url: string;
  publishedAt: number;
}
interface Feed {
  accountId: string;
  posts: FeedPost[];
}

function record(input: unknown): Record<string, unknown> {
  return input && typeof input === "object" ? input as Record<string, unknown> : {};
}

function postLink(raw: unknown) {
  if (typeof raw !== "string") return null;
  // Provider links can include the author's handle before /p/ or /reel/.
  return normalizeInstagramPostUrl(raw.replace(
    /^(https:\/\/(?:www\.)?instagram\.com)\/[A-Za-z0-9._]+(?=\/(?:p|reel|tv)\/)/i,
    "$1",
  ));
}

export function parseMonitorFeed(input: unknown, username: string, checkedAt: Date): Feed | null {
  const payload = record(input);
  const data = record(payload.data);
  const author = record(data.author);
  if (payload.success !== true || author.private !== false || typeof author.id !== "string"
      || !author.id || normalizeInstagramUsername(author.username) !== username) return null;

  const rows = Array.isArray(data.posts) ? data.posts : record(data.posts).items;
  if (!Array.isArray(rows)) return author.posts_count === 0 ? { accountId: author.id, posts: [] } : null;
  if (!rows.length) return author.posts_count === 0 ? { accountId: author.id, posts: [] } : null;
  const posts = new Map<string, FeedPost>();
  for (const row of rows.slice(0, 12)) {
    const post = record(record(row).post);
    if (record(post.flags).deleted === true) continue;
    const link = postLink(post.url);
    const publishedAt = typeof post.published_at === "string" ? Date.parse(post.published_at) : NaN;
    if (link && Number.isFinite(publishedAt) && publishedAt <= checkedAt.getTime()) {
      posts.set(link.shortcode, { url: link.url, publishedAt });
    }
  }
  return posts.size ? { accountId: author.id, posts: [...posts.values()] } : null;
}

export async function fetchMonitorFeed(username: string, checkedAt: Date, apiKey: string) {
  const url = new URL("https://www.socialcrawl.dev/v1/instagram/profile");
  url.searchParams.set("handle", username);
  url.searchParams.set("include", "posts");
  url.searchParams.set("trim", "true");
  const response = await fetch(url, {
    headers: { "x-api-key": apiKey, Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  const payload = await response.json().catch(() => null);
  const creditsUsed = record(payload).credits_used;
  console.info("[profile-monitor] SocialCrawl result", {
    status: response.status, creditsUsed: typeof creditsUsed === "number" ? creditsUsed : null,
  });
  return response.ok ? parseMonitorFeed(payload, username, checkedAt) : null;
}

export function measureMonitorChanges(feed: Feed, watermark: string | null, checkedAt: Date) {
  if (!watermark) return { watermark: checkedAt.toISOString(), links: [] as string[] };

  const boundary = Date.parse(watermark);
  const posts = feed.posts.filter((post) => post.publishedAt > boundary).sort((a, b) => b.publishedAt - a.publishedAt);
  return {
    watermark: new Date(posts[0]?.publishedAt ?? boundary).toISOString(),
    links: posts.map((post) => post.url),
  };
}
