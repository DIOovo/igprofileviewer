import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { CirclePlay, Clock, Images, CircleUserRound } from "lucide-react";
import AnonymousStoryViewerTool from "@/components/AnonymousStoryViewerTool";
import ComparisonTable from "@/components/ComparisonTable";
import JsonLd from "@/components/JsonLd";
import TrustBar from "@/components/TrustBar";
import {
  STORY_VIEWER_BREADCRUMB_SCHEMA,
  STORY_VIEWER_CANNOT_SEE,
  STORY_VIEWER_DESCRIPTION,
  STORY_VIEWER_FAQ,
  STORY_VIEWER_H1,
  STORY_VIEWER_HOW_ANONYMOUS_WORKS,
  STORY_VIEWER_HOW_IT_WORKS,
  STORY_VIEWER_PUBLIC_DATA_STATEMENT,
  STORY_VIEWER_SUBTITLE,
  STORY_VIEWER_TITLE,
  STORY_VIEWER_URL,
  STORY_VIEWER_USE_CASES,
  STORY_VIEWER_WHAT_YOU_CAN_SEE,
  buildStoryViewerFaqSchema,
  buildStoryViewerWebApplicationSchema,
} from "@/lib/stories/content";
import { isFreeTierEnabled } from "@/lib/feature-flags";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: STORY_VIEWER_TITLE,
    description: STORY_VIEWER_DESCRIPTION,
    alternates: { canonical: STORY_VIEWER_URL },
    robots: { index: true, follow: true },
    openGraph: {
      title: STORY_VIEWER_TITLE,
      description: STORY_VIEWER_DESCRIPTION,
      url: STORY_VIEWER_URL,
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: STORY_VIEWER_TITLE,
      description: STORY_VIEWER_DESCRIPTION,
    },
  };
}

const cardClass = "rounded-2xl border border-slate-200 bg-white p-6 shadow-sm";

export default async function AnonymousStoryViewerPage() {
  const freeTierEnabled = await isFreeTierEnabled();
  const faqItems = freeTierEnabled
    ? STORY_VIEWER_FAQ
    : STORY_VIEWER_FAQ.filter((item) => item.question !== "Is ScanInsta free?");
  return (
    <>
      <JsonLd data={buildStoryViewerWebApplicationSchema(freeTierEnabled)} />
      <JsonLd data={buildStoryViewerFaqSchema(freeTierEnabled)} />
      <JsonLd data={STORY_VIEWER_BREADCRUMB_SCHEMA} />

      <section data-section="hero-tool" className="relative overflow-hidden border-b border-slate-200 bg-white">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-gradient-to-b from-indigo-50/70 to-transparent" />
        <div className="container-page relative py-12 sm:py-20">
          <div className="mx-auto max-w-3xl text-center">
            <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl">{STORY_VIEWER_H1}</h1>
            <p className="mx-auto mt-4 max-w-2xl text-base text-slate-600 sm:text-lg">{STORY_VIEWER_SUBTITLE}</p>
          </div>
          <div className="mt-7"><AnonymousStoryViewerTool /></div>
          <div className="mt-7"><TrustBar /></div>
        </div>
      </section>

      <section data-section="example-output" className="container-page py-14" aria-labelledby="story-example-heading">
        <div className="mx-auto max-w-3xl">
          <h2 id="story-example-heading" className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">See what you get</h2>
          <article className="mt-8 overflow-hidden rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="grid gap-6 sm:grid-cols-[220px_1fr] sm:items-center">
              <div className="relative mx-auto aspect-[9/16] w-full max-w-[220px] overflow-hidden rounded-xl bg-slate-100">
                <Image
                  src="/anonymous-story-viewer/anonymous-story-viewer-example.jpg"
                  alt="Captured public Instagram Story example"
                  fill
                  className="object-cover"
                  sizes="220px"
                />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">Captured example</p>
                <h3 className="mt-2 text-xl font-bold text-slate-900">Example output for a public account</h3>
                <p className="mt-3 text-sm leading-7 text-slate-600">A Story lookup returns the currently available public images and videos together. Use Previous and Next to browse the returned Story tray without another lookup.</p>
              </div>
            </div>
          </article>
        </div>
      </section>

      <section data-section="how-it-works" id="how-it-works" className="container-page py-14">
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">How it works</h2>
        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {STORY_VIEWER_HOW_IT_WORKS.map((title, index) => <div key={title} className={cardClass}><div className="mb-4 flex h-10 w-10 items-center justify-center rounded-full bg-indigo-600 text-sm font-bold text-white">{index + 1}</div><h3 className="font-semibold text-slate-900">{title}</h3></div>)}
        </div>
      </section>

      <section data-section="what-you-can-see" id="features" className="container-page py-14">
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">What you can see</h2>
        <div className="mt-10 grid gap-6 sm:grid-cols-2">
          {STORY_VIEWER_WHAT_YOU_CAN_SEE.map((card, index) => { const CardIcon = [CirclePlay, Images, Clock, CircleUserRound][index]; return <div key={card.title} className={cardClass}><div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600"><CardIcon className="h-5 w-5" aria-hidden="true" /></div><h3 className="font-semibold text-slate-900">{card.title}</h3><p className="mt-2 text-sm leading-relaxed text-slate-600">{card.text}</p></div>; })}
        </div>
      </section>

      <section data-section="how-anonymous-works" className="container-page py-14">
        <article className="mx-auto max-w-3xl rounded-3xl border border-slate-200 bg-white p-7 shadow-sm sm:p-10">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">How the anonymous part works</h2>
          <div className="mt-5 space-y-4 leading-relaxed text-slate-600">
            {STORY_VIEWER_HOW_ANONYMOUS_WORKS.map((line) => <p key={line}>{line}</p>)}
          </div>
        </article>
      </section>

      <section data-section="cannot-see" className="container-page py-14">
        <div className="mx-auto max-w-3xl">
          <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">What you can&apos;t see</h2>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2">
            {STORY_VIEWER_CANNOT_SEE.map((item) => <li key={item} className={cardClass}><h3 className="font-semibold text-slate-900">{item}</h3></li>)}
          </ul>
          <p className="mt-6 text-center text-sm text-slate-600">Want content an account keeps visible long term? <Link href="/highlights-viewer" className="font-semibold text-indigo-600 hover:text-indigo-700">View public Story Highlights →</Link></p>
        </div>
      </section>

      <section data-section="related-tools" className="container-page py-14">
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">More ways to view an account</h2>
        <div className="mt-10 grid gap-6 md:grid-cols-3">
          <article className={cardClass}><h3 className="text-lg font-semibold text-slate-900">Highlights Viewer</h3><p className="mt-3 text-sm leading-7 text-slate-600">See the public Story Highlights an account keeps on its profile, and open a collection to view the media inside.</p><Link href="/highlights-viewer" className="mt-4 inline-flex font-semibold text-indigo-600 hover:text-indigo-700">View public Story Highlights →</Link></article>
          <article className={cardClass}><h3 className="text-lg font-semibold text-slate-900">Post Viewer</h3><p className="mt-3 text-sm leading-7 text-slate-600">Paste a post link to see the photo or video, the caption, and the public engagement numbers for a single public post.</p><Link href="/post-viewer" className="mt-4 inline-flex font-semibold text-indigo-600 hover:text-indigo-700">View a single post →</Link></article>
          <article className={cardClass}><h3 className="text-lg font-semibold text-slate-900">Profile Viewer</h3><p className="mt-3 text-sm leading-7 text-slate-600">Enter a username to see a public account&apos;s profile photo, bio, follower count, and recent posts.</p><Link href="/" className="mt-4 inline-flex font-semibold text-indigo-600 hover:text-indigo-700">View a full profile →</Link></article>
        </div>
      </section>

      <section data-section="use-cases" className="container-page py-14">
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Ways to use a story lookup</h2>
        <div className="mt-10 grid gap-6 sm:grid-cols-2">
          {STORY_VIEWER_USE_CASES.map((title) => <article key={title} className={cardClass}><h3 className="font-semibold text-slate-900">{title}</h3></article>)}
        </div>
      </section>

      <section data-section="intent-comparison" className="container-page py-14">
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Anonymous Story Viewer vs Story Viewer</h2>
        <div className="mt-10 grid gap-6 md:grid-cols-2">
          <article className={cardClass}><h3 className="text-lg font-semibold text-slate-900">Anonymous Story Viewer</h3><p className="mt-3 text-sm leading-7 text-slate-600">Focuses on viewing currently available public Stories without connecting your Instagram account.</p></article>
          <article className={cardClass}><h3 className="text-lg font-semibold text-slate-900">General Story Viewer</h3><p className="mt-3 text-sm leading-7 text-slate-600">A broader search term for viewing current Stories, which ScanInsta does not currently expose as a separate tool page.</p></article>
        </div>
      </section>

      <ComparisonTable
        dataSection="app-comparison"
        title="Anonymous Story Viewer vs. app-based viewers"
        description={null}
        showPricingLink={false}
        rows={[
          { feature: "Install", browser: "Nothing — runs in your browser", app: "Typically requires an app" },
          { feature: "Login required", browser: "No Instagram login", app: "Often asks you to sign in" },
          { feature: "Private accounts", browser: "No", app: "Not reliably supported" },
          { feature: "Price", browser: freeTierEnabled ? "See pricing" : "See pricing", app: "Free or paid" },
        ]}
      />

      <section data-section="free-to-start" className="container-page py-14">
        <div className="mx-auto max-w-3xl rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">{freeTierEnabled ? "Free to start" : "Plans start at $9/month"}</h2>
          {freeTierEnabled ? (
            <>
              <p className="mt-3 text-slate-600">Anonymous Story Viewer includes 1 free Story lookup per day. One lookup checks a public account&apos;s active Stories, and browsing every Story returned does not use another lookup.</p>
              <p className="mt-3 text-sm text-slate-500">Paid Story lookups with active Stories use 5 credits. If no active Stories are found, paid accounts are not charged for that lookup.</p>
            </>
          ) : (
            <p className="mt-3 text-slate-600">Paid Story lookups with active Stories use 5 credits. If no active Stories are found, paid accounts are not charged for that lookup.</p>
          )}
          <Link href="/pricing" className="mt-5 inline-flex font-semibold text-indigo-600 hover:text-indigo-700">See pricing →</Link>
        </div>
      </section>

      <section data-section="faq" id="faq" className="container-page py-14">
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Frequently asked questions</h2>
        <div className="mx-auto mt-10 max-w-3xl space-y-3">
          {faqItems.map((item) => (
            <details key={item.question} className="rounded-xl border border-slate-200 bg-white shadow-sm">
              <summary className="cursor-pointer px-5 py-4 font-semibold text-slate-900">{item.question}</summary>
              <p className="px-5 pb-5 text-sm leading-relaxed text-slate-600">{item.answer}</p>
              {"links" in item ? (
                <p className="px-5 pb-5 text-sm">
                  {item.links.map((link) => (
                    <Link key={link.href} href={link.href} className="inline-flex font-semibold text-indigo-600 hover:text-indigo-700">{link.label} →</Link>
                  ))}
                </p>
              ) : null}
            </details>
          ))}
        </div>
      </section>

      <section data-section="bottom-cta" className="container-page py-14">
        <div className="rounded-3xl bg-gradient-to-br from-indigo-600 to-violet-600 px-6 py-14 text-center">
          <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">View public Instagram Stories</h2>
          <p className="mt-3 text-sm text-indigo-100">No Instagram login required</p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-4">
            <a href="#story-search" className="rounded-xl bg-white px-7 py-3 font-semibold text-indigo-700 shadow-sm hover:bg-indigo-50">View Stories</a>
            <Link href="/pricing" className="rounded-xl border border-white/30 px-7 py-3 font-semibold text-white hover:bg-white/10">See pricing →</Link>
          </div>
        </div>
        <p className="mt-6 text-center text-xs text-slate-400">{STORY_VIEWER_PUBLIC_DATA_STATEMENT}</p>
      </section>
    </>
  );
}
