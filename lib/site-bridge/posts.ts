import { randomUUID } from "node:crypto";
import { bridgeDate, cleanBlogHtml, editorialAuthor, postFields, postRevision, type BlogRow } from "@/lib/blog/record";
import { blogSnapshot, type BlogDatabase } from "@/lib/blog/store";
import { site } from "@/lib/site";
import { failure } from "./protocol";

type Input = Record<string, unknown>;
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const textLimits = {
  title: 500, slug: 160, excerpt: 2000, content: 180_000,
  seo_title: 500, seo_description: 2000, featured_image: 2000,
} as const;

export const postManifestFields = {
  title: { type: "text", required: true, max: textLimits.title },
  slug: { type: "text", max: textLimits.slug },
  excerpt: { type: "text", max: textLimits.excerpt },
  content: { type: "long_text", max: textLimits.content },
  status: { type: "text" },
  seo_title: { type: "text", max: textLimits.seo_title },
  seo_description: { type: "text", max: textLimits.seo_description },
  featured_image: { type: "text", max: textLimits.featured_image },
  noindex: { type: "boolean" },
} as const;

export function isObject(value: unknown): value is Input {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function hasOnly(input: Input, keys: readonly string[]): boolean {
  return Object.keys(input).every((key) => keys.includes(key));
}

function entry(row: BlogRow) {
  return {
    id: row.id,
    type: "post",
    url: `${site.url}/blog/${row.slug}`,
    published_at: row.published_at && bridgeDate(row.published_at),
    updated_at: bridgeDate(row.updated_at),
    ...postFields(row),
    rev: row.rev,
  };
}

function summary(row: Omit<BlogRow, "content">) {
  const { content: _content, ...item } = entry({ ...row, content: "" });
  return item;
}

const validateType = (input: Input) => typeof input.type !== "string" || !input.type
  ? failure("bad_args", "A content type is required.")
  : input.type !== "post" ? failure("unknown_type", "The requested content type is unavailable.") : undefined;

export async function listPosts(db: BlogDatabase | undefined, input: Input) {
  const invalidType = validateType(input);
  if (invalidType) return invalidType;
  const { status, search = "", cursor, limit = 20 } = input;
  if (!hasOnly(input, ["type", "status", "search", "cursor", "limit"])
    || (status !== undefined && status !== "published" && status !== "draft" && status !== "trash")
    || (cursor !== undefined && (typeof cursor !== "string" || cursor.length > 160 || !slugPattern.test(cursor)))
    || typeof search !== "string" || search.length > 500
    || typeof limit !== "number" || !Number.isSafeInteger(limit) || limit < 1) {
    return failure("bad_args", "The list filters or pagination parameters are invalid.");
  }
  const pageSize = Math.min(limit, 100);
  if (!db) {
    if (status === "draft") return failure("bad_args", "This environment only has published posts.");
    const posts = status === "trash" ? [] : blogSnapshot().filter((post) => post.title.toLowerCase().includes(search.toLowerCase()));
    const remaining = posts.filter(({ id }) => !cursor || id > cursor).sort((a, b) => a.id.localeCompare(b.id));
    const rows = remaining.slice(0, pageSize);
    return { ok: true as const, data: {
      items: rows.map(summary),
      next_cursor: remaining.length > pageSize ? rows.at(-1)?.id ?? null : null,
      total: posts.length,
    } };
  }

  const statusFilter = status === "trash" ? "trashed_at IS NOT NULL" : "trashed_at IS NULL AND (? IS NULL OR status = ?)";
  const values = status === "trash" ? [] : [status ?? null, status ?? null];
  const filter = `${statusFilter} AND instr(lower(title), lower(?)) > 0`;
  const [{ results }, count] = await Promise.all([
    db.prepare(`
      SELECT id, slug, title, excerpt, status, published_at, updated_at, seo_title, seo_description,
        featured_image, noindex, test, trashed_at, author, rev
      FROM blog_posts WHERE ${filter} AND id > ? ORDER BY id LIMIT ?
    `).bind(...values, search, cursor ?? "", pageSize + 1).all<Omit<BlogRow, "content">>(),
    db.prepare(`SELECT count(*) AS total FROM blog_posts WHERE ${filter}`)
      .bind(...values, search).first<{ total: number }>(),
  ]);
  const page = results.slice(0, pageSize);
  return { ok: true as const, data: {
    items: page.map(summary), total: count?.total ?? 0,
    next_cursor: results.length > pageSize ? page.at(-1)?.id ?? null : null,
  } };
}

export async function getPost(db: BlogDatabase | undefined, input: Input) {
  const invalidType = validateType(input);
  if (invalidType) return invalidType;
  const byId = Object.hasOwn(input, "id");
  const identifier = byId ? input.id : input.slug;
  if (!hasOnly(input, ["type", "id", "slug"]) || byId === Object.hasOwn(input, "slug")
    || typeof identifier !== "string" || !identifier || identifier.length > 160) {
    return failure("bad_args", "Provide exactly one content ID or slug.");
  }
  const post = db
    ? await db.prepare(byId ? "SELECT * FROM blog_posts WHERE id = ?" : "SELECT * FROM blog_posts WHERE slug = ?")
      .bind(identifier).first<BlogRow>()
    : blogSnapshot().find((row) => (byId ? row.id : row.slug) === identifier);
  return post ? { ok: true as const, data: entry(post) } : failure("not_found", "The blog post was not found.");
}

const notFound = () => failure("not_found", "The blog post was not found.");
const slugTaken = () => failure("slug_taken", "A blog post already uses this slug.");
const stale = () => failure("stale", "The blog post has changed since it was read.");

function validImage(url: string) {
  if (url === "" || /^\/(?!\/)[^\\\s]*$/.test(url)) return true;
  try { return new URL(url).protocol === "https:"; } catch { return false; }
}

function mergeFields(row: BlogRow, fields: Input, creating: boolean) {
  if (!hasOnly(fields, Object.keys(postManifestFields))) return null;
  const next = { ...row };
  for (const name of Object.keys(textLimits) as (keyof typeof textLimits)[]) {
    if (!Object.hasOwn(fields, name)) continue;
    const value = fields[name];
    if (typeof value !== "string") return null;
    if (!creating && value === row[name]) continue;
    if (value.length > textLimits[name]) return null;
    next[name] = value;
  }
  if ((creating || next.slug !== row.slug) && next.slug && !slugPattern.test(next.slug)) return null;
  if (!creating && !next.slug) return null;
  if (creating && !next.title.trim()) return null;
  if (!validImage(next.featured_image)) return null;
  if (next.content !== row.content) next.content = cleanBlogHtml(next.content);
  if (Object.hasOwn(fields, "status")) {
    if (fields.status !== "draft" && fields.status !== "published") return null;
    next.status = fields.status;
  }
  if (Object.hasOwn(fields, "noindex")) {
    if (typeof fields.noindex !== "boolean") return null;
    next.noindex = Number(fields.noindex);
  }
  return next;
}

export async function createPost(db: BlogDatabase, input: Input, signal: AbortSignal) {
  const invalidType = validateType(input);
  if (invalidType) return invalidType;
  if (!hasOnly(input, ["type", "fields", "test"]) || !isObject(input.fields)
    || (input.test !== undefined && typeof input.test !== "boolean")) {
    return failure("bad_args", "Provide content fields and an optional boolean test flag.");
  }
  const updated_at = new Date().toISOString();
  const row = mergeFields({
    id: randomUUID(), slug: "", title: "", excerpt: "", content: "", status: "draft",
    published_at: null, updated_at, seo_title: "", seo_description: "", featured_image: "",
    noindex: 0, test: Number(input.test === true), trashed_at: null, author: editorialAuthor, rev: "",
  }, input.fields, true);
  if (!row || (Object.hasOwn(input.fields, "slug") && !row.slug)) {
    return failure("bad_field", "One or more blog fields are invalid.");
  }
  const suppliedSlug = row.slug;
  const baseSlug = row.title.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-")
    .slice(0, 140).replace(/^-+|-+$/g, "") || "post";
  if (row.status === "published") row.published_at = updated_at;
  for (let suffix = 1; suffix <= 1000; suffix++) {
    signal.throwIfAborted();
    row.slug = suppliedSlug || (suffix === 1 ? baseSlug : `${baseSlug}-${suffix}`);
    row.rev = postRevision(row, site.url);
    const saved = await db.prepare(`
      INSERT INTO blog_posts (id, slug, title, excerpt, content, status, published_at, updated_at,
        seo_title, seo_description, featured_image, noindex, test, trashed_at, author, rev)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(slug) DO NOTHING RETURNING *
    `).bind(row.id, row.slug, row.title, row.excerpt, row.content, row.status, row.published_at,
      row.updated_at, row.seo_title, row.seo_description, row.featured_image, row.noindex,
      row.test, row.trashed_at, row.author, row.rev).first<BlogRow>();
    if (saved) return { ok: true as const, data: entry(saved) };
    if (suppliedSlug) return slugTaken();
  }
  return slugTaken();
}

export async function changePost(db: BlogDatabase, op: "content_update" | "content_trash" | "content_restore", input: Input, signal: AbortSignal) {
  const invalidType = validateType(input);
  if (invalidType) return invalidType;
  const update = op === "content_update";
  if (!hasOnly(input, update ? ["type", "id", "if_rev", "fields"] : ["type", "id", "if_rev"])
    || typeof input.id !== "string" || !input.id || input.id.length > 160) {
    return failure("bad_args", "A valid content ID is required.");
  }
  if (typeof input.if_rev !== "string" || !input.if_rev) return failure("rev_required", "Read the current revision first.");
  if (update && !isObject(input.fields)) return failure("bad_args", "An object of content fields is required.");
  const current = await db.prepare("SELECT * FROM blog_posts WHERE id = ?").bind(input.id).first<BlogRow>();
  if (!current) return notFound();
  if (input.if_rev !== current.rev) return stale();
  if (op === "content_restore" && !current.trashed_at) return { ok: true as const, data: entry(current) };
  if (op === "content_trash" && current.trashed_at) return { ok: true as const, data: entry(current) };
  if (update && current.trashed_at) return failure("forbidden", "Restore the post before editing it.");

  const next = update ? mergeFields(current, input.fields as Input, false) : { ...current };
  if (!next) return failure("bad_field", "One or more blog fields are invalid.");
  const now = new Date().toISOString();
  if (op === "content_trash") next.trashed_at = now;
  if (op === "content_restore") next.trashed_at = null;
  if (update && next.status === "published" && !next.published_at) next.published_at = now;
  if (update && postRevision(next, site.url) !== current.rev) next.updated_at = now;
  next.rev = postRevision(next, site.url);

  signal.throwIfAborted();
  try {
    const saved = await db.prepare(`
      UPDATE blog_posts SET slug = ?, title = ?, excerpt = ?, content = ?, status = ?, published_at = ?,
        updated_at = ?, seo_title = ?, seo_description = ?, featured_image = ?, noindex = ?, trashed_at = ?, rev = ?
      WHERE id = ? AND rev = ? AND slug = ? AND title = ? AND excerpt = ? AND content = ? AND status = ?
        AND published_at IS ? AND updated_at = ? AND seo_title = ? AND seo_description = ?
        AND featured_image = ? AND noindex = ? AND trashed_at IS ? AND test = ? AND author = ?
      RETURNING *
    `).bind(next.slug, next.title, next.excerpt, next.content, next.status, next.published_at,
      next.updated_at, next.seo_title, next.seo_description, next.featured_image, next.noindex, next.trashed_at, next.rev,
      current.id, current.rev, current.slug, current.title, current.excerpt, current.content, current.status,
      current.published_at, current.updated_at, current.seo_title, current.seo_description,
      current.featured_image, current.noindex, current.trashed_at, current.test, current.author).first<BlogRow>();
    return saved ? { ok: true as const, data: entry(saved) } : stale();
  } catch (error) {
    if (error instanceof Error && /UNIQUE constraint failed: blog_posts\.slug/i.test(error.message)) return slugTaken();
    throw error;
  }
}

export async function purgeTestPost(db: BlogDatabase, input: Input, signal: AbortSignal) {
  const invalidType = validateType(input);
  if (invalidType) return invalidType;
  if (!hasOnly(input, ["type", "id"]) || typeof input.id !== "string" || !input.id || input.id.length > 160) {
    return failure("bad_args", "A valid content ID is required.");
  }
  signal.throwIfAborted();
  const removed = await db.prepare("DELETE FROM blog_posts WHERE id = ? AND test = 1 AND trashed_at IS NOT NULL RETURNING id")
    .bind(input.id).first<{ id: string }>();
  return removed ? { ok: true as const, data: {} } : failure("not_test", "Only a test post in the trash can be purged.");
}
