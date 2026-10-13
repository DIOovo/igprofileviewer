import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { CircleUserRound, Images, Layers3, PlaySquare } from "lucide-react";
import HighlightsViewerTool from "@/components/HighlightsViewerTool";
import JsonLd from "@/components/JsonLd";
import TrustBar from "@/components/TrustBar";
import ComparisonTable from "@/components/ComparisonTable";
import {
  buildHighlightsViewerFaqSchema,
  buildHighlightsViewerWebApplicationSchema,
  HIGHLIGHTS_EXAMPLE,
  HIGHLIGHTS_VIEWER_DESCRIPTION,
  HIGHLIGHTS_VIEWER_DESCRIPTION_PAID,
  HIGHLIGHTS_VIEWER_FAQ,
  HIGHLIGHTS_VIEWER_TITLE,
  HIGHLIGHTS_VIEWER_URL,
} from "@/lib/highlights/content";
import { isFreeTierEnabled } from "@/lib/feature-flags";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const freeTierEnabled = await isFreeTierEnabled();
  const description = freeTierEnabled ? HIGHLIGHTS_VIEWER_DESCRIPTION : HIGHLIGHTS_VIEWER_DESCRIPTION_PAID;
  return {
    title: HIGHLIGHTS_VIEWER_TITLE,
    description,
    alternates: { canonical: HIGHLIGHTS_VIEWER_URL },
    robots: { index: true, follow: true },
    openGraph: {
      title: HIGHLIGHTS_VIEWER_TITLE,
      description,
      url: HIGHLIGHTS_VIEWER_URL,
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: HIGHLIGHTS_VIEWER_TITLE,
      description,
    },
  };
}

const cardClass = "rounded-2xl border border-slate-200 bg-white p-6 shadow-sm";

export default async function HighlightsViewerPage() {
  const freeTierEnabled = await isFreeTierEnabled();
  const faqItems = freeTierEnabled
    ? HIGHLIGHTS_VIEWER_FAQ
    : HIGHLIGHTS_VIEWER_FAQ.filter((item) => item.question !== "Is ScanInsta free?");
  return (
    <>
      <JsonLd data={buildHighlightsViewerWebApplicationSchema(freeTierEnabled)} />
      <JsonLd data={buildHighlightsViewerFaqSchema(freeTierEnabled)} />

      <section data-section="hero-tool" className="relative overflow-hidden border-b border-slate-200 bg-white">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-gradient-to-b from-indigo-50/70 to-transparent" />
        <div className="container-page relative py-12 sm:py-20">
          <div className="mx-auto max-w-3xl text-center">
            <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl">Instagram Highlights Viewer</h1>
            <p className="mx-auto mt-4 max-w-2xl text-base text-slate-600 sm:text-lg">Enter a username to see a public account&apos;s story highlights — the highlights list, each cover, and what&apos;s inside them. No login, no app, nothing to install.</p>
          </div>
          <div className="mt-7"><HighlightsViewerTool /></div>
        </div>
      </section>

      <section data-section="trust-bar" className="border-b border-slate-200 bg-white py-5"><TrustBar /></section>

      <section data-section="example-output" className="container-page py-14" aria-labelledby="highlights-example-heading">
        <div className="mx-auto max-w-3xl">
          <h2 id="highlights-example-heading" className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">See what you get</h2>
          <article className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <p className="mb-5 text-sm font-semibold text-slate-700">@{HIGHLIGHTS_EXAMPLE.username}</p>
            <div className="flex gap-5 overflow-x-auto pb-3">
              {HIGHLIGHTS_EXAMPLE.covers.map((highlight) => (
                <div key={highlight.title} className="w-28 shrink-0 text-center">
                  <div className="relative mx-auto h-24 w-24 overflow-hidden rounded-full border-2 border-indigo-200 bg-slate-100 p-1">
                    <div className="relative h-full w-full overflow-hidden rounded-full"><Image src={highlight.src} alt="" fill className="object-cover" /></div>
                  </div>
                  <p className="mt-2 truncate text-sm font-semibold text-slate-800">{highlight.title}</p>
                </div>
              ))}
            </div>
            <div className="mt-6 grid gap-5 border-t border-slate-100 pt-6 sm:grid-cols-[180px_1fr] sm:items-center">
              <div className="relative aspect-[9/16] overflow-hidden rounded-xl bg-slate-100"><Image src={HIGHLIGHTS_EXAMPLE.expanded.src} alt={`Public media from @${HIGHLIGHTS_EXAMPLE.username}'s ${HIGHLIGHTS_EXAMPLE.expanded.title} highlight`} fill className="object-cover" /></div>
              <div><p className="text-xs font-semibold text-indigo-600">{HIGHLIGHTS_EXAMPLE.expanded.title}</p><h3 className="mt-2 text-xl font-bold text-slate-900">Public highlight media</h3><time dateTime={HIGHLIGHTS_EXAMPLE.expanded.publishedAt} className="mt-3 block text-sm text-slate-500">{HIGHLIGHTS_EXAMPLE.expanded.publishedLabel}</time></div>
            </div>
          </article>
          <p className="mt-4 text-center text-sm text-slate-500">Example output for a public account.</p>
        </div>
      </section>

      <section data-section="how-it-works" id="how-it-works" className="container-page py-14">
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">How it works</h2>
        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {["Enter a username", "We read the account's public highlights", "Open a highlight to see the media inside"].map((title, index) => <div key={title} className={cardClass}><div className="mb-4 flex h-10 w-10 items-center justify-center rounded-full bg-indigo-600 text-sm font-bold text-white">{index + 1}</div><h3 className="font-semibold text-slate-900">{title}</h3></div>)}
        </div>
      </section>

      <section data-section="feature-cards" id="features" className="container-page py-14">
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Explore public Story Highlights</h2>
        <div className="mt-10 grid gap-6 sm:grid-cols-2">
          {[
            [Layers3, "Highlights List", "See the public highlight collections currently returned for an account."],
            [Images, "Highlight Covers", "Browse each available collection by its cover and title."],
            [PlaySquare, "Media Inside", "Open a highlight to view available image and video media with individual publish times."],
            [CircleUserRound, "No Login Needed", "Use the browser-based viewer without an Instagram login or installed app."],
          ].map(([Icon, title, text]) => { const CardIcon = Icon as typeof Images; return <div key={String(title)} className={cardClass}><div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600"><CardIcon className="h-5 w-5" aria-hidden="true" /></div><h3 className="font-semibold text-slate-900">{String(title)}</h3><p className="mt-2 text-sm leading-relaxed text-slate-600">{String(text)}</p></div>; })}
        </div>
      </section>

      <section data-section="visible-fields" className="container-page py-14">
        <div className="mx-auto max-w-3xl rounded-3xl border border-slate-200 bg-white p-7 shadow-sm sm:p-10">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">What you can see in Instagram highlights</h2>
          <p className="mt-4 leading-relaxed text-slate-600">A public highlights lookup can show the highlight title and cover. When you open a highlight, it can show the available image or video media and the publish time attached to individual items.</p>
          <p className="mt-4 leading-relaxed text-slate-600">Highlights from private accounts, deleted or unavailable highlights, and other non-public content cannot be shown. Some individual items may not include text, and media availability can change.</p>
        </div>
      </section>

      <section data-section="how-highlights-work" className="container-page py-14">
        <article className="mx-auto max-w-3xl">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">How Instagram highlights work</h2>
          <div className="mt-5 space-y-4 leading-8 text-slate-600">
            <p>Instagram Stories are posts designed for temporary sharing. An account may use them for quick updates, event moments, campaign announcements, behind-the-scenes clips, or other content that does not need a permanent place in the main post grid. A Story and a regular photo, Reel, or carousel serve different purposes, even when they cover the same subject.</p>
            <p>A Highlight is a collection of Story items that the account owner has chosen to keep on the Profile. Each collection has a title and cover, which helps visitors understand its theme before opening it. A brand might group product launches, customer questions, events, or locations into separate Highlights. A creator might organize travel, projects, recommendations, or recurring topics in the same way.</p>
            <p>This viewer begins with those public collections. The list lets you identify the available themes, while opening one collection shows its available image and video items in sequence. Individual items may include a publish time and may include text, but those fields are not present in every case. The viewer only works with information currently available to the public. If an account is private, a collection has been removed, or an item can no longer be accessed publicly, ScanInsta cannot display it.</p>
          </div>
        </article>
      </section>

      <section data-section="related-lookups" className="container-page py-14">
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Related lookups on ScanInsta</h2>
        <div className="mt-10 grid gap-6 md:grid-cols-2">
          <article className={cardClass}><h3 className="text-lg font-semibold text-slate-900">Instagram highlights</h3><p className="mt-3 text-sm leading-7 text-slate-600">Instagram highlights are public Story collections that an account owner keeps on the Profile. A list lookup focuses on the collection titles, covers, and available item counts. This makes it useful for understanding the subjects an account considers worth keeping visible beyond the original Story post.</p></article>
          <article className={cardClass}><h3 className="text-lg font-semibold text-slate-900">Instagram story highlights viewer</h3><p className="mt-3 text-sm leading-7 text-slate-600">A story highlights viewer adds a second step: opening one public collection to see its available image and video items. Each opened collection is a separate lookup. For account-level bio and audience numbers, use the <Link href="/" className="font-semibold text-indigo-600 hover:text-indigo-700">Profile Viewer</Link> instead.</p></article>
        </div>
      </section>

      <section data-section="use-cases" className="container-page py-14">
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Ways to use a highlights lookup</h2>
        <div className="mt-10 grid gap-6 sm:grid-cols-2">{[
          "Research the content themes an account keeps",
          "Check what campaigns a brand has run before",
          "Understand an account's style before outreach",
          "Compare how often an account updates its highlights",
        ].map((title) => <article key={title} className={cardClass}><h3 className="font-semibold text-slate-900">{title}</h3></article>)}</div>
      </section>

      <section data-section="viewer-comparison" className="container-page py-14">
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Highlights Viewer vs Profile Viewer vs Post Viewer</h2>
        <div className="mx-auto mt-8 max-w-3xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><table className="w-full text-left"><thead><tr className="border-b border-slate-200"><th className="p-4 text-sm font-semibold text-slate-500">Tool</th><th className="p-4 text-sm font-semibold text-slate-500">Best for</th></tr></thead><tbody>{[
          ["Highlights Viewer", "Public Story Highlights"], ["Profile Viewer", "Full public profile"], ["Post Viewer", "Single public post or Reel"],
        ].map((row) => <tr key={row[0]} className="border-b border-slate-100 last:border-0"><td className="p-4 font-semibold text-slate-900">{row[0]}</td><td className="p-4 text-sm text-slate-600">{row[1]}</td></tr>)}</tbody></table></div>
        <div className="mt-6 flex flex-wrap justify-center gap-5 text-sm"><Link href="/" className="font-semibold text-indigo-600 hover:text-indigo-700">View a full profile →</Link><Link href="/post-viewer" className="font-semibold text-indigo-600 hover:text-indigo-700">View a single post →</Link></div>
      </section>

      <ComparisonTable
        dataSection="app-comparison"
        title="Instagram highlights viewer vs. app-based viewers"
        description={null}
        showPricingLink={false}
        rows={[
          { feature: "Install", browser: "Nothing — runs in your browser", app: "Typically requires an app" },
          { feature: "Login required", browser: "No Instagram login", app: "Often asks you to sign in" },
          { feature: "Private accounts", browser: "No", app: "Not reliably supported" },
          { feature: "Price", browser: freeTierEnabled ? "Free tier" : "See plans", app: "Free or paid" },
        ]}
      />

      <section data-section="pricing" className="container-page py-14"><div className="mx-auto max-w-3xl rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm"><h2 className="text-2xl font-bold tracking-tight text-slate-900">{freeTierEnabled ? "Free — 3 lookups a day" : "Plans start at $9/month"}</h2><p className="mt-3 text-slate-600">Viewing an account&apos;s highlights list uses one lookup. Opening a highlight to see the media inside uses another lookup.</p><Link href="/pricing" className="mt-5 inline-flex font-semibold text-indigo-600 hover:text-indigo-700">See pricing →</Link></div></section>

      <section className="container-page pb-6 text-center"><p className="text-sm text-slate-600">Looking for Stories that are still live? <Link href="/anonymous-story-viewer" className="inline-flex font-semibold text-indigo-600 hover:text-indigo-700">Watch Instagram stories anonymously →</Link></p></section>

      <section data-section="faq" id="faq" className="container-page py-14">
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Frequently asked questions</h2>
        <div className="mx-auto mt-10 max-w-3xl space-y-3">{faqItems.map((item) => <details key={item.question} className="rounded-xl border border-slate-200 bg-white shadow-sm"><summary className="cursor-pointer px-5 py-4 font-semibold text-slate-900">{item.question}</summary><p className="px-5 pb-5 text-sm leading-relaxed text-slate-600">{item.answer}</p></details>)}</div>
        <p className="mt-8 text-center text-sm text-slate-600">Learn more about public-data research in the <Link href="/guides" className="font-semibold text-indigo-600 hover:text-indigo-700">ScanInsta guides →</Link></p>
      </section>

      <section data-section="bottom-cta" className="container-page py-14"><div className="rounded-3xl bg-gradient-to-br from-indigo-600 to-violet-600 px-6 py-14 text-center"><h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">{freeTierEnabled ? "Start free — no signup" : "Get started — no signup"}</h2><p className="mt-3 text-sm text-indigo-100">{freeTierEnabled ? "3 lookups a day, free · no card required" : "Paid plans start at $9/month"}</p><div className="mt-7 flex flex-wrap justify-center gap-4"><a href="#highlights-search" className="rounded-xl bg-white px-7 py-3 font-semibold text-indigo-700 shadow-sm hover:bg-indigo-50">Start now</a><Link href="/pricing" className="rounded-xl border border-white/30 px-7 py-3 font-semibold text-white hover:bg-white/10">See pricing →</Link></div></div></section>
    </>
  );
}
