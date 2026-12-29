import { createHash } from "node:crypto";
import sanitizeHtml from "sanitize-html";
import type { BlogParagraph, BlogPost } from "../blog";

export interface BlogRow {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  status: "draft" | "published";
  published_at: string | null;
  updated_at: string;
  seo_title: string;
  seo_description: string;
  featured_image: string;
  noindex: number;
  test: number;
  trashed_at: string | null;
  author: string;
  rev: string;
}

export const publicBlogFilter = "status = 'published' AND test = 0 AND trashed_at IS NULL";

export const editorialAuthor = "ScanInsta Editorial";

export function cleanBlogHtml(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: [...sanitizeHtml.defaults.allowedTags, "img"],
    allowedAttributes: { a: ["href", "title"], img: ["src", "alt", "width", "height", "loading"] },
    allowedClasses: { p: ["mt-3"], h2: ["text-xl", "font-semibold", "text-slate-900"], a: ["font-medium", "text-indigo-700", "underline", "underline-offset-2"] },
    allowedSchemes: ["http", "https", "mailto"],
    allowProtocolRelative: false,
  });
}

function escapeHtml(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

function paragraph(text: BlogParagraph) {
  const body = typeof text === "string" ? escapeHtml(text) : text.map((part) =>
    typeof part === "string" ? escapeHtml(part) :
      `<a class="font-medium text-indigo-700 underline underline-offset-2" href="${escapeHtml(part.href)}">${escapeHtml(part.label)}</a>`,
  ).join("");
  return `<p class="mt-3">${body}</p>`;
}

export function bridgeDate(date: string): string {
  return date.endsWith("T00:00:00.000Z") ? date.slice(0, 10) : date;
}

export function postFields(row: BlogRow) {
  return {
    title: row.title,
    slug: row.slug,
    excerpt: row.excerpt,
    content: row.content,
    status: row.trashed_at ? "trash" : row.status,
    seo_title: row.seo_title,
    seo_description: row.seo_description,
    featured_image: row.featured_image,
    noindex: Boolean(row.noindex),
  };
}

export function postRevision(row: Omit<BlogRow, "rev">, origin: string): string {
  const data = {
    id: row.id,
    type: "post",
    url: `${origin}/blog/${row.slug}`,
    published_at: row.published_at && bridgeDate(row.published_at),
    updated_at: bridgeDate(row.updated_at),
    ...postFields({ ...row, rev: "" }),
  };
  return createHash("sha256").update(JSON.stringify(data)).digest("hex");
}

export function seedBlogPost(post: BlogPost, origin: string): BlogRow {
  const html = [paragraph(post.intro), ...post.sections.map(({ heading, paragraphs }) =>
    `<section><h2 class="text-xl font-semibold text-slate-900">${escapeHtml(heading)}</h2>${paragraphs.map(paragraph).join("")}</section>`,
  )].join("");
  const row = {
    id: post.slug,
    slug: post.slug,
    title: post.title,
    excerpt: post.description,
    content: cleanBlogHtml(html),
    status: "published" as const,
    published_at: new Date(post.published).toISOString(),
    updated_at: new Date(post.modified ?? post.published).toISOString(),
    seo_title: post.title,
    seo_description: post.description,
    featured_image: "",
    noindex: 0,
    test: 0,
    trashed_at: null,
    author: editorialAuthor,
  };
  return { ...row, rev: postRevision(row, origin) };
}
