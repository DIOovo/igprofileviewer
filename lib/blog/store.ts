import { getCloudflareContext } from "@opennextjs/cloudflare";
import { site } from "../site";
import { blogPosts } from "../blog";
import { exportedBlog } from "./d1-export";
import { type BlogRow, publicBlogFilter, seedBlogPost } from "./record";

type BlogValue = string | number | null;
interface BlogStatement {
  bind(...values: BlogValue[]): BlogStatement;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ results: T[] }>;
}
export interface BlogDatabase {
  prepare(query: string): BlogStatement;
}

export function getBlogDatabase(): BlogDatabase | undefined {
  if (process.env.SCANINSTA_BLOG_READ_ONLY_SNAPSHOT === "true") {
    if (!exportedBlog?.length) throw new Error("The blog rollback snapshot is missing.");
    return undefined;
  }
  let database: BlogDatabase | undefined;
  try {
    const { env } = getCloudflareContext();
    database = (env as typeof env & { BLOG_DB?: BlogDatabase }).BLOG_DB;
  } catch {
    // Plain Next.js and unit tests do not have a Workers request context.
  }
  if (!database && process.env.SCANINSTA_DEPLOYMENT_ENV === "production") {
    throw new Error("The production blog database binding is missing.");
  }
  return database;
}

export const blogSnapshot = () => exportedBlog ?? blogPosts.map((post) => seedBlogPost(post, site.url));

export async function getPublicBlogPost(slug: string): Promise<BlogRow | undefined> {
  const db = getBlogDatabase();
  if (!db) return blogSnapshot().find((post) => post.slug === slug);
  const post = await db.prepare(`SELECT * FROM blog_posts WHERE slug = ? AND ${publicBlogFilter}`)
    .bind(slug).first<BlogRow>();
  return post ?? undefined;
}

type BlogSummary = Pick<BlogRow, "slug" | "title" | "excerpt" | "published_at" | "updated_at">;

export async function listPublicBlogPosts(indexable = false): Promise<BlogSummary[]> {
  const db = getBlogDatabase();
  if (!db) return blogSnapshot().filter((row) => !indexable || !row.noindex).slice();
  const filter = indexable ? `${publicBlogFilter} AND noindex = 0` : publicBlogFilter;
  const { results } = await db.prepare(`
    SELECT slug, title, excerpt, published_at, updated_at
    FROM blog_posts WHERE ${filter} ORDER BY published_at DESC, slug
  `).all<BlogSummary>();
  return results;
}
