import { locales } from "@/i18n/config";
import { blogPosts, type BlogParagraph, type BlogPost } from "@/lib/blog";
import { site } from "@/lib/site";
import { failure, sha256, type BridgeReply } from "./protocol";

const textField = { type: "text", writable: false };

const manifest = {
  protocol: 1,
  bridge_version: "1.0.0",
  software: "ScanInsta (Next.js)",
  languages: locales,
  types: [{
    type: "post",
    label: "Blog post",
    ops: ["list", "get"],
    statuses: ["published"],
    content_format: "html",
    fields: {
      title: textField,
      slug: textField,
      excerpt: textField,
      content: { type: "long_text", writable: false },
      status: textField,
      seo_title: textField,
      seo_description: textField,
      noindex: { type: "boolean", writable: false },
    },
  }],
  site_info: {
    ops: ["get"],
    fields: { title: textField, description: textField },
  },
  cache_purge: false,
  test_cleanup: false,
};

type Input = Record<string, unknown>;

const postsBySlug = new Map(
  [...blogPosts].sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .map((post) => [post.slug, post]),
);

function isObject(value: unknown): value is Input {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function hasOnly(input: Input, keys: readonly string[]): boolean {
  return Object.keys(input).every((key) => keys.includes(key));
}

function escapeHtml(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

function renderParagraph(text: BlogParagraph): string {
  const body = typeof text === "string" ? escapeHtml(text) : text.map((part) =>
    typeof part === "string" ? escapeHtml(part)
      : `<a href="${escapeHtml(part.href)}">${escapeHtml(part.label)}</a>`,
  ).join("");
  return `<p>${body}</p>`;
}

function withRevision<T extends object>(data: T): T & { rev: string } {
  return { ...data, rev: sha256(JSON.stringify(data)) };
}

function serializePost(post: BlogPost) {
  const content = [renderParagraph(post.intro), ...post.sections.map(({ heading, paragraphs }) =>
    `<section><h2>${escapeHtml(heading)}</h2>${paragraphs.map(renderParagraph).join("")}</section>`,
  )].join("\n");

  // The slug is the stable identifier in the static blog's URL and data.
  return withRevision({
    id: post.slug,
    type: "post",
    url: `${site.url}/blog/${post.slug}`,
    published_at: post.published,
    updated_at: post.modified ?? post.published,
    title: post.title,
    slug: post.slug,
    excerpt: post.description,
    content,
    status: "published",
    seo_title: post.title,
    seo_description: post.description,
    noindex: false,
  });
}

function validatePostType(input: Input): BridgeReply | undefined {
  if (typeof input.type !== "string" || !input.type) return failure("bad_args", "A content type is required.");
  if (input.type !== "post") return failure("unknown_type", "The requested content type is unavailable.");
}

function listPosts(input: Input): BridgeReply {
  const invalidType = validatePostType(input);
  if (invalidType) return invalidType;

  const { status, cursor, search, limit = 20 } = input;
  if (!hasOnly(input, ["type", "limit", "cursor", "status", "search"])
    || (status !== undefined && status !== "published" && status !== "trash")
    || (cursor !== undefined && (typeof cursor !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(cursor)))
    || (search !== undefined && typeof search !== "string")
    || typeof limit !== "number" || !Number.isSafeInteger(limit) || limit < 1) {
    return failure("bad_args", "The list filters or pagination parameters are invalid.");
  }

  const query = typeof search === "string" ? search.toLowerCase() : "";
  const matches = status === "trash" ? [] : [...postsBySlug.values()]
    .filter((post) => post.title.toLowerCase().includes(query));
  const remaining = cursor === undefined ? matches : matches.filter(({ slug }) => slug > cursor);
  const page = remaining.slice(0, Math.min(limit, 100));
  const items = page.map((post) => {
    const { content: _content, ...summary } = serializePost(post);
    return summary;
  });
  return {
    ok: true,
    data: {
      items,
      next_cursor: remaining.length > page.length ? page[page.length - 1].slug : null,
      total: matches.length,
    },
  };
}

function getPost(input: Input): BridgeReply {
  const invalidType = validatePostType(input);
  if (invalidType) return invalidType;

  const hasId = Object.hasOwn(input, "id");
  const hasSlug = Object.hasOwn(input, "slug");
  const identifier = hasId ? input.id : input.slug;
  if (!hasOnly(input, ["type", "id", "slug"]) || hasId === hasSlug
    || typeof identifier !== "string" || !identifier) {
    return failure("bad_args", "Provide exactly one content ID or slug.");
  }

  const post = postsBySlug.get(identifier);
  return post ? { ok: true, data: serializePost(post) } : failure("not_found", "The blog post was not found.");
}

export function dispatchBridgeOperation(payload: unknown): BridgeReply {
  if (!isObject(payload) || !hasOnly(payload, ["op", "input"])
    || typeof payload.op !== "string" || !isObject(payload.input)) {
    return failure("bad_args", "Provide an operation name and an input object.");
  }

  switch (payload.op) {
    case "manifest":
      return Object.keys(payload.input).length === 0
        ? { ok: true, data: manifest }
        : failure("bad_args", "Manifest takes no arguments.");
    case "content_list":
      return listPosts(payload.input);
    case "content_get":
      return getPost(payload.input);
    case "site_get":
      return Object.keys(payload.input).length === 0
        ? { ok: true, data: withRevision({ title: site.title, description: site.description }) }
        : failure("bad_args", "Site info takes no arguments.");
    case "content_create":
    case "content_update":
    case "content_trash":
    case "content_restore":
    case "content_purge_test":
    case "site_update":
    case "cache_purge":
      return failure("not_supported", "This Site Bridge exposes read-only content and site info.");
    default:
      return failure("unknown_op", "The requested Site Bridge operation is unknown.");
  }
}
