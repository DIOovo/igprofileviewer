import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import sitemap from "@/app/sitemap";
import { getPublicBlogPost, type BlogDatabase } from "@/lib/blog/store";
import { dispatchBridgeOperation } from "./content";

const cloudflare = vi.hoisted(() => ({ db: undefined as BlogDatabase | undefined }));
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: () => ({ env: { BLOG_DB: cloudflare.db } }),
}));

const signal = new AbortController().signal;
function call(op: string, input: Record<string, unknown> = {}) {
  return dispatchBridgeOperation({ op, input }, signal);
}
type Item = { id: string; rev: string; status: string; content: string; slug: string; title: string; excerpt: string };
function result<T = Item>(reply: Awaited<ReturnType<typeof call>>): T {
  expect(reply.ok).toBe(true);
  if (!reply.ok) throw new Error(reply.code);
  return reply.data as T;
}

describe("Site Bridge persistence with the D1 schema", () => {
  let sqlite: DatabaseSync;
  beforeEach(() => {
    sqlite = new DatabaseSync(":memory:");
    sqlite.exec(readFileSync(new URL("../../db/blog/0001_blog_posts.sql", import.meta.url), "utf8"));
    cloudflare.db = {
      prepare(sql) {
        const statement = sqlite.prepare(sql);
        const query: ReturnType<BlogDatabase["prepare"]> = {
          bind(...values) {
            return {
              ...query,
              first: async <T>() => (statement.get(...values) ?? null) as T | null,
              all: async <T>() => ({ results: statement.all(...values) as T[] }),
            };
          },
          first: async <T>() => (statement.get() ?? null) as T | null,
          all: async <T>() => ({ results: statement.all() as T[] }),
        };
        return query;
      },
    };
  });
  afterEach(() => {
    cloudflare.db = undefined;
    sqlite.close();
  });

  it("creates, edits, publishes, trashes and restores against the same store as the public site", async () => {
    expect(result(await call("manifest"))).toMatchObject({ bridge_version: "1.1.0", cache_purge: true, test_cleanup: true });
    const first = result(await call("content_create", { type: "post", fields: {
      title: "Public article", excerpt: "Test excerpt",
      content: '<p><a href="javascript:evil()">Link</a><img src="/safe.jpg" onerror="evil()"><script>evil()</script></p>',
    } }));
    expect(first).toMatchObject({ slug: "public-article", status: "draft" });
    expect(first.content).toContain('<img src="/safe.jpg"');
    expect(first.content).not.toMatch(/evil|javascript:|onerror/);
    const sameTitle = result(await call("content_create", { type: "post", test: true, fields: { title: first.title } }));
    expect(sameTitle.slug).toBe("public-article-2");
    const url = `https://scaninsta.com/blog/${first.slug}`;
    expect(await getPublicBlogPost(first.slug)).toBeUndefined();
    expect((await sitemap()).some((row) => row.url === url)).toBe(false);
    expect(await call("content_create", { type: "post", fields: { title: "Duplicate", slug: first.slug } }))
      .toMatchObject({ code: "slug_taken" });

    const base = { type: "post", id: first.id, if_rev: first.rev };
    const [left, right] = await Promise.all([
      call("content_update", { ...base, fields: { status: "published" } }),
      call("content_update", { ...base, fields: { status: "published" } }),
    ]);
    const successful = [left, right].find((reply) => reply.ok);
    expect([left, right].find((reply) => !reply.ok)).toMatchObject({ code: "stale" });
    const published = result(successful!);
    expect(published).toMatchObject({ status: "published", excerpt: "Test excerpt" });
    expect(published.rev).not.toBe(first.rev);
    expect(await getPublicBlogPost(first.slug)).toMatchObject({ rev: published.rev });
    expect((await sitemap()).some((row) => row.url === url)).toBe(true);

    const hidden = result(await call("content_update", {
      type: "post", id: published.id, if_rev: published.rev, fields: { noindex: true },
    }));
    expect(await getPublicBlogPost(first.slug)).toBeDefined();
    expect((await sitemap()).some((row) => row.url === url)).toBe(false);

    const trashed = result(await call("content_trash", { type: "post", id: hidden.id, if_rev: hidden.rev }));
    expect(trashed.status).toBe("trash");
    expect(await getPublicBlogPost(first.slug)).toBeUndefined();
    const trash = result<{ items: Item[] }>(await call("content_list", { type: "post", status: "trash" }));
    expect(trash.items.map(({ id }) => id)).toEqual([trashed.id]);
    expect(await call("content_purge_test", { type: "post", id: trashed.id })).toMatchObject({ code: "not_test" });
    expect(result(await call("content_restore", { type: "post", id: trashed.id, if_rev: trashed.rev }))).toEqual(hidden);
  });

  it("keeps test posts private even when published and only purges a trashed test post", async () => {
    const draft = result(await call("content_create", { type: "post", test: true, fields: { title: "Fixture", status: "published" } }));
    const keys = { type: "post", id: draft.id };
    expect(await getPublicBlogPost(draft.slug)).toBeUndefined();
    expect((await sitemap()).some(({ url }) => url.endsWith(`/${draft.slug}`))).toBe(false);
    expect(await call("content_purge_test", keys)).toMatchObject({ code: "not_test" });
    result(await call("content_trash", { ...keys, if_rev: draft.rev }));
    expect(await call("content_purge_test", keys)).toEqual({ ok: true, data: {} });
    expect(await call("content_get", keys)).toMatchObject({ code: "not_found" });
  });
});
