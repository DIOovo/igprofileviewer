import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { buildBlogMetadata, formatBlogDate } from "@/lib/blog";
import { bridgeDate } from "@/lib/blog/record";
import { getPublicBlogPost } from "@/lib/blog/store";
import { site } from "@/lib/site";

export const dynamic = "force-dynamic";

const getPost = cache(getPublicBlogPost);

type ArticlePageProps = { params: Promise<{ locale: string; slug: string }> };

async function getArticle(params: ArticlePageProps["params"]) {
  const { locale, slug } = await params;
  if (locale !== "en") notFound();
  const post = await getPost(slug);
  if (!post) notFound();
  return post;
}

export async function generateMetadata({ params }: ArticlePageProps): Promise<Metadata> {
  const post = await getArticle(params);
  return buildBlogMetadata(`/blog/${post.slug}`, post.seo_title || post.title, post.seo_description || post.excerpt, "article", {
    noindex: Boolean(post.noindex), image: post.featured_image,
  });
}

export default async function BlogArticlePage({ params }: ArticlePageProps) {
  const post = await getArticle(params);
  const url = `${site.url}/blog/${post.slug}`;
  const schema = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    datePublished: post.published_at && bridgeDate(post.published_at),
    dateModified: bridgeDate(post.updated_at),
    author: { "@type": "Organization", name: post.author },
    ...(post.featured_image ? { image: new URL(post.featured_image, site.url).href } : {}),
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
  };

  return (
    <article className="container-page py-14">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, "\\u003c") }} />
      <div className="mx-auto max-w-3xl">
        <Link href="/blog" className="text-sm font-medium text-indigo-700 hover:underline">Blog</Link>
        <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">{post.title}</h1>
        <p className="mt-3 text-sm text-slate-500">
          {post.author}{post.published_at && (<> · <time dateTime={bridgeDate(post.published_at)}>{formatBlogDate(post.published_at)}</time></>)}
        </p>
        <div data-blog-body className="mt-5 space-y-6 text-base leading-relaxed text-slate-600">
          <div className="contents [&>section]:mt-6" dangerouslySetInnerHTML={{ __html: post.content }} />
          <p className="border-t border-slate-200 pt-4 text-sm">
            ScanInsta is an independent third-party tool. It is not affiliated with Instagram or Meta.
          </p>
        </div>
      </div>
    </article>
  );
}
