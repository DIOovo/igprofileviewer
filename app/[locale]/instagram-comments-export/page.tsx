import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import CommentViewerTool from "@/components/CommentViewerTool";
import JsonLd from "@/components/JsonLd";
import { resolveCurrency } from "@/lib/currency-server";
import { COMMENT_EXPORT_PATH } from "@/lib/comments/export";
import { buildPageMetadata } from "@/lib/i18n/page-metadata";
import { normalizeInstagramPostUrl } from "@/lib/post/url";
import { site } from "@/lib/site";

export const dynamic = "force-dynamic";

const title = "Instagram Comments Export to CSV & Excel";
const description = "Export comments from a public Instagram post or Reel to CSV or Excel. Save usernames, timestamps and reply counts. One free page per day after sign-in.";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ post?: string | string[] }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  if ((await params).locale !== "en") notFound();
  return buildPageMetadata({ locale: "en", path: COMMENT_EXPORT_PATH, title, description });
}

export default async function InstagramCommentsExport({ params, searchParams }: Props) {
  if ((await params).locale !== "en") notFound();
  const [search, currency] = await Promise.all([searchParams, resolveCurrency("en")]);
  const postUrl = normalizeInstagramPostUrl(search.post)?.url ?? "";

  return (
    <>
      <JsonLd data={{
        "@context": "https://schema.org",
        "@type": "WebApplication",
        name: title,
        url: site.url + COMMENT_EXPORT_PATH,
        applicationCategory: "UtilitiesApplication",
        operatingSystem: "Any",
        description,
      }} />

      <section className="border-b border-slate-200 bg-gradient-to-b from-indigo-50/70 to-white">
        <div className="container-page py-12 sm:py-20">
          <div className="mx-auto mb-7 max-w-3xl text-center">
            <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl">Instagram Comments Export</h1>
            <p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-slate-600 sm:text-lg">
              Paste a public Instagram post or Reel link, preview its available comments, and save the results as CSV or Excel.
            </p>
          </div>
          <CommentViewerTool key={postUrl} currency={currency} exportMode initialPostUrl={postUrl} />
        </div>
      </section>

      <section className="container-page py-12 sm:py-16">
        <div className="mx-auto grid max-w-3xl gap-10 text-sm leading-7 text-slate-600 sm:text-base">
          <div>
            <h2 className="text-2xl font-semibold text-slate-900">How to export Instagram comments</h2>
            <ol className="mt-3 list-decimal space-y-2 pl-5">
              <li>Copy the link to a public post or Reel and paste it into the tool.</li>
              <li>Sign in to ScanInsta, choose Top or Recent, and load the first page of comments.</li>
              <li>Choose Download CSV or Download Excel. To include more comments, load another page before downloading.</li>
            </ol>
          </div>
          <div>
            <h2 className="text-2xl font-semibold text-slate-900">Download Instagram comments to CSV or Excel</h2>
            <p className="mt-3">The spreadsheet includes the username, display name, comment text, UTC timestamp, likes, reply count, and comment link where supplied. Available top-level comments are included. Reply counts are provided where available, and full reply threads stay on Instagram.</p>
          </div>
          <div>
            <h2 className="text-2xl font-semibold text-slate-900">Free preview and additional pages</h2>
            <p className="mt-3">Sign in to ScanInsta for one free comment page per UTC day, subject to daily availability. The number of comments on that page depends on what Instagram returns. Each additional page with new comments costs 5 Credits. You can load up to three pages per lookup and download the loaded comments as often as you need.</p>
            <p className="mt-3">See <Link href="/pricing" className="font-semibold text-indigo-700 hover:underline">ScanInsta pricing</Link> for Credits. You can also browse with the <Link href="/comment-viewer" className="font-semibold text-indigo-700 hover:underline">Instagram Comment Viewer</Link>.</p>
          </div>
        </div>
      </section>
    </>
  );
}
