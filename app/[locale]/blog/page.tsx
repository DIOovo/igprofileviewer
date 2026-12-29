import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { buildBlogMetadata, formatBlogDate } from "@/lib/blog";
import { bridgeDate } from "@/lib/blog/record";
import { listPublicBlogPosts } from "@/lib/blog/store";

export const dynamic = "force-dynamic";

const title = "ScanInsta Blog";
const description = "Practical guides for viewing public Instagram profiles, posts, Stories, Highlights and comments, with steps for checking what is available in your browser.";

type BlogPageProps = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: BlogPageProps): Promise<Metadata> {
  if ((await params).locale !== "en") notFound();
  return buildBlogMetadata("/blog", title, description, "website");
}

export default async function BlogPage({ params }: BlogPageProps) {
  if ((await params).locale !== "en") notFound();
  const blogPosts = await listPublicBlogPosts();

  return (
    <section className="container-page py-14">
      <div className="mx-auto max-w-3xl">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">{title}</h1>
        <p className="mt-4 text-base leading-relaxed text-slate-600">{description}</p>
        <ul className="mt-8 space-y-4">
          {blogPosts.map((post) => (
            <li key={post.slug} className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-lg font-semibold text-slate-900">
                <Link href={`/blog/${post.slug}`} className="hover:text-indigo-700 hover:underline">
                  {post.title}
                </Link>
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{post.excerpt}</p>
              {post.published_at && (
                <time dateTime={bridgeDate(post.published_at)} className="mt-3 block text-sm text-slate-500">
                  {formatBlogDate(post.published_at)}
                </time>
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
