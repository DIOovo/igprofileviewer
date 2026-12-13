import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { blogAuthor, blogPosts, buildBlogMetadata, formatBlogDate, type BlogParagraph } from "@/lib/blog";
import { site } from "@/lib/site";

type ArticlePageProps = { params: Promise<{ locale: string; slug: string }> };

async function getArticle(params: ArticlePageProps["params"]) {
  const { locale, slug } = await params;
  if (locale !== "en") notFound();
  const post = blogPosts.find((entry) => entry.slug === slug);
  if (!post) notFound();
  return post;
}

export async function generateMetadata({ params }: ArticlePageProps): Promise<Metadata> {
  const post = await getArticle(params);
  return buildBlogMetadata(`/blog/${post.slug}`, post.title, post.description, "article");
}

function Paragraph({ text }: { text: BlogParagraph }) {
  return (
    <p className="mt-3">
      {typeof text === "string" ? text : text.map((part) => typeof part === "string" ? part : (
        <Link key={part.label} href={part.href} className="font-medium text-indigo-700 underline underline-offset-2">
          {part.label}
        </Link>
      ))}
    </p>
  );
}

export default async function BlogArticlePage({ params }: ArticlePageProps) {
  const post = await getArticle(params);
  const url = `${site.url}/blog/${post.slug}`;
  const schema = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    datePublished: post.published,
    dateModified: post.modified ?? post.published,
    author: { "@type": "Organization", name: blogAuthor },
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
  };

  return (
    <article className="container-page py-14">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, "\\u003c") }} />
      <div className="mx-auto max-w-3xl">
        <Link href="/blog" className="text-sm font-medium text-indigo-700 hover:underline">Blog</Link>
        <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">{post.title}</h1>
        <p className="mt-3 text-sm text-slate-500">
          {blogAuthor} · <time dateTime={post.published}>{formatBlogDate(post.published)}</time>
        </p>
        <div data-blog-body className="mt-5 space-y-6 text-base leading-relaxed text-slate-600">
          <Paragraph text={post.intro} />
          {post.sections.map((section) => (
            <section key={section.heading}>
              <h2 className="text-xl font-semibold text-slate-900">{section.heading}</h2>
              {section.paragraphs.map((paragraph, index) => (
                <Paragraph key={index} text={paragraph} />
              ))}
            </section>
          ))}
          <p className="border-t border-slate-200 pt-4 text-sm">
            ScanInsta is an independent third-party tool. It is not affiliated with Instagram or Meta.
          </p>
        </div>
      </div>
    </article>
  );
}
