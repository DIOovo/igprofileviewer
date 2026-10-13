import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { BarChart3, Captions, ImageIcon, ShieldCheck } from "lucide-react";
import JsonLd from "@/components/JsonLd";
import PostViewerTool from "@/components/PostViewerTool";
import TrustBar from "@/components/TrustBar";
import {
  buildPostViewerFaqSchema,
  buildPostViewerWebApplicationSchema,
  POST_VIEWER_DESCRIPTION,
  POST_VIEWER_DESCRIPTION_PAID,
  POST_VIEWER_FAQ,
  POST_VIEWER_TITLE,
} from "@/lib/post/content";
import { isFreeTierEnabled } from "@/lib/feature-flags";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const freeTierEnabled = await isFreeTierEnabled();
  const description = freeTierEnabled ? POST_VIEWER_DESCRIPTION : POST_VIEWER_DESCRIPTION_PAID;
  return {
    title: POST_VIEWER_TITLE,
    description,
    alternates: { canonical: "https://scaninsta.com/post-viewer" },
    robots: { index: true, follow: true },
    openGraph: {
      title: POST_VIEWER_TITLE,
      description,
      url: "https://scaninsta.com/post-viewer",
      type: "website",
    },
    twitter: { card: "summary_large_image", title: POST_VIEWER_TITLE, description },
  };
}

const cardClass = "rounded-2xl border border-slate-200 bg-white p-6 shadow-sm";

export default async function PostViewerPage() {
  const freeTierEnabled = await isFreeTierEnabled();
  const faqItems = freeTierEnabled
    ? POST_VIEWER_FAQ
    : POST_VIEWER_FAQ.filter((item) => item.question !== "Is ScanInsta free?");
  return (
    <>
      <JsonLd data={buildPostViewerWebApplicationSchema(freeTierEnabled)} />
      <JsonLd data={buildPostViewerFaqSchema(freeTierEnabled)} />

      <section data-section="hero-tool" className="relative overflow-hidden border-b border-slate-200 bg-white">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-gradient-to-b from-indigo-50/70 to-transparent" />
        <div className="container-page relative py-12 sm:py-20">
          <div className="mx-auto max-w-3xl text-center">
            <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl">Instagram Post Viewer</h1>
            <p className="mx-auto mt-4 max-w-2xl text-base text-slate-600 sm:text-lg">Paste a post link to see the photo or video, the caption, and the public engagement numbers — no login, no app, nothing to install.</p>
            <Link href="/" className="mt-4 inline-flex text-sm font-semibold text-indigo-600 hover:text-indigo-700">View a full profile →</Link>
          </div>
          <div className="mt-7"><PostViewerTool /></div>
        </div>
      </section>

      <section data-section="trust-bar" className="border-b border-slate-200 bg-white py-5"><TrustBar /></section>

      <section data-section="example-output" className="container-page py-14" aria-labelledby="post-example-heading">
        <div className="mx-auto max-w-3xl">
          <h2 id="post-example-heading" className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">See what you get</h2>
          <article className="mx-auto mt-8 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm sm:grid sm:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
            <div className="relative aspect-square bg-slate-100"><Image src="/post-viewer-nasa-example.jpg" alt="NASA public Instagram Reel example" fill priority className="object-cover" /></div>
            <div className="p-6">
              <div className="flex items-center justify-between gap-3"><p className="font-semibold text-slate-900">@nasa</p><time dateTime="2026-08-14T20:01:26.000Z" className="text-sm text-slate-500">Aug 14, 2026</time></div>
              <p className="mt-4 line-clamp-6 text-sm leading-relaxed text-slate-600">America&apos;s newest and most exciting aerospace technology expo and air show is landing at @NASAKennedy in Florida on Nov. 7–8. In honor of America&apos;s 250th anniversary, NASA and external collaborators are hosting MAX POWER.</p>
              <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-slate-100 pt-4"><div><dt className="text-xs uppercase tracking-wide text-slate-400">Likes</dt><dd className="mt-1 font-semibold text-slate-900">99,993</dd></div><div><dt className="text-xs uppercase tracking-wide text-slate-400">Comments</dt><dd className="mt-1 font-semibold text-slate-900">1,070</dd></div></dl>
            </div>
          </article>
          <p className="mt-4 text-center text-sm text-slate-500">Example output for a public post.</p>
        </div>
      </section>

      <section data-section="how-it-works" id="how-it-works" className="container-page py-14">
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">How it works</h2>
        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {["Copy the post link", "We read the public post data", "See the media, caption and engagement numbers"].map((title, index) => <div key={title} className={cardClass}><div className="mb-4 flex h-10 w-10 items-center justify-center rounded-full bg-indigo-600 text-sm font-bold text-white">{index + 1}</div><h3 className="font-semibold text-slate-900">{title}</h3></div>)}
        </div>
      </section>

      <section data-section="feature-cards" id="features" className="container-page py-14">
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">What the post viewer shows</h2>
        <div className="mt-10 grid gap-6 sm:grid-cols-2">
          {[
            [ImageIcon, "Post Media", "See the public image, video thumbnail, or carousel media returned for the post."],
            [Captions, "Caption", "Read the caption that accompanies the public post when it is available."],
            [BarChart3, "Public Engagement Numbers", "Check the public like count and comment count without showing liker or comment lists."],
            [ShieldCheck, "No Login Needed", "Use the browser-based tool without an Instagram login, password, or installed app."],
          ].map(([Icon, title, text]) => { const CardIcon = Icon as typeof ImageIcon; return <div key={String(title)} className={cardClass}><div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600"><CardIcon className="h-5 w-5" aria-hidden="true" /></div><h3 className="font-semibold text-slate-900">{String(title)}</h3><p className="mt-2 text-sm leading-relaxed text-slate-600">{String(text)}</p></div>; })}
        </div>
      </section>

      <section data-section="visible-fields" className="container-page py-14">
        <div className="mx-auto max-w-3xl rounded-3xl border border-slate-200 bg-white p-7 shadow-sm sm:p-10">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">What you can see on a public Instagram post</h2>
          <p className="mt-4 leading-relaxed text-slate-600">A lookup can show the author, publish time, caption, public image or video thumbnail, like count, and comment count when Instagram exposes those fields. It does not provide posts from private accounts, deleted posts, followers-only posts, or other unavailable content.</p>
          <p className="mt-4 text-sm text-slate-600">Want account-level information instead? <Link href="/" className="font-semibold text-indigo-600 hover:text-indigo-700">View a full profile →</Link></p>
        </div>
      </section>

      <section data-section="reels-likes-comments" className="container-page py-14">
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Reels, likes and comments</h2>
        <div className="mt-10 grid gap-6 lg:grid-cols-3">
          <article className={cardClass}><h3 className="font-semibold text-slate-900">Instagram Reels viewer</h3><p className="mt-3 text-sm leading-7 text-slate-600">Paste a public Instagram Reel link into the same viewer used for photo and video posts. ScanInsta can show the public media thumbnail, caption, author, publish time, and engagement counts when available. The result stays focused on that one Reel. Content from private accounts, deleted Reels, age-restricted pages, or posts Instagram does not expose publicly may be unavailable.</p></article>
          <article className={cardClass}><h3 className="font-semibold text-slate-900">Instagram likes viewer</h3><p className="mt-3 text-sm leading-7 text-slate-600">ScanInsta displays the public like count available for the post at lookup time. It does not provide a list of accounts that liked the post. Like counts can be unavailable when Instagram hides the metric or it cannot be retrieved. Treat the number as a public engagement signal for the individual post.</p></article>
          <article className={cardClass}><h3 className="font-semibold text-slate-900">Instagram comments viewer</h3><p className="mt-3 text-sm leading-7 text-slate-600">The post result includes the public comment count when it is available. It does not display comment text, commenters, replies, or a browsable comment list. The count gives you a quick post-level engagement check while keeping the result focused on the single public post or Reel.</p></article>
        </div>
      </section>

      <section data-section="use-cases" className="container-page py-14">
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Ways to use a post-level lookup</h2>
        <div className="mt-10 grid gap-6 sm:grid-cols-2">{[
          ["Save a post reference for outreach", "Keep the exact public post, caption, author, and engagement numbers together while preparing outreach."],
          ["Verify what an account posted", "Open the shared post link and review the public content attached to that single post."],
          ["Check post engagement before a collaboration", "Compare the public like and comment counts on the post relevant to a proposed collaboration."],
          ["Research a competitor's content", "Review one public competitor post and its visible engagement without mixing in profile-level metrics."],
        ].map(([title, text]) => <article key={title} className={cardClass}><h3 className="font-semibold text-slate-900">{title}</h3><p className="mt-2 text-sm leading-relaxed text-slate-600">{text}</p></article>)}</div>
      </section>

      <section data-section="viewer-comparison" className="container-page py-14">
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Post Viewer vs Profile Viewer</h2>
        <div className="mx-auto mt-8 max-w-3xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><table className="w-full text-left"><thead><tr className="border-b border-slate-200"><th className="p-4 text-sm font-semibold text-slate-500">Tool</th><th className="p-4 text-sm font-semibold text-slate-500">Best for</th></tr></thead><tbody><tr className="border-b border-slate-100"><td className="p-4 font-semibold text-slate-900">ScanInsta Post Viewer</td><td className="p-4 text-sm text-slate-600">One public Instagram Post or Reel</td></tr><tr><td className="p-4 font-semibold text-slate-900">ScanInsta Profile Viewer</td><td className="p-4 text-sm text-slate-600">An entire public Instagram Profile</td></tr></tbody></table></div>
        <div className="mt-6 flex flex-wrap justify-center gap-5 text-center"><Link href="/" className="font-semibold text-indigo-600 hover:text-indigo-700">View a full profile →</Link><Link href="/highlights-viewer" className="font-semibold text-indigo-600 hover:text-indigo-700">View public Story Highlights →</Link></div>
      </section>

      <section data-section="app-comparison" className="container-page py-14">
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Instagram post viewer vs. app-based viewers</h2>
        <div className="mt-10 overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm"><table className="w-full min-w-[560px] text-left"><thead><tr className="border-b border-slate-200"><th className="p-4 text-sm font-semibold text-slate-500">Feature</th><th className="bg-indigo-50/60 p-4 text-sm font-semibold text-slate-900">ScanInsta</th><th className="p-4 text-sm font-semibold text-slate-500">App-based viewers</th></tr></thead><tbody>{[
          ["Install", "Nothing — runs in your browser", "Typically requires an app"], ["Login required", "No Instagram login", "Often asks you to sign in"], ["Private accounts", "Not supported", "Not reliably supported"], ["Price", freeTierEnabled ? "Free tier" : "See plans", "Free or paid"],
        ].map((row) => <tr key={row[0]} className="border-b border-slate-100 last:border-0"><td className="p-4 text-sm font-medium text-slate-700">{row[0]}</td><td className="bg-indigo-50/60 p-4 text-sm text-slate-900">{row[1]}</td><td className="p-4 text-sm text-slate-500">{row[2]}</td></tr>)}</tbody></table></div>
      </section>

      <section data-section="pricing" className="container-page py-14"><div className="mx-auto max-w-3xl rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm"><h2 className="text-2xl font-bold tracking-tight text-slate-900">{freeTierEnabled ? "Free — 3 lookups a day" : "Plans start at $9/month"}</h2><p className="mt-3 text-slate-600">Paid plans start at $9/month</p><Link href="/pricing" className="mt-5 inline-flex font-semibold text-indigo-600 hover:text-indigo-700">See pricing →</Link></div></section>

      <section data-section="faq" id="faq" className="container-page py-14">
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Frequently asked questions</h2>
        <div className="mx-auto mt-10 max-w-3xl space-y-3">{faqItems.map((item) => <details key={item.question} className="rounded-xl border border-slate-200 bg-white shadow-sm"><summary className="cursor-pointer px-5 py-4 font-semibold text-slate-900">{item.question}</summary><p className="px-5 pb-5 text-sm leading-relaxed text-slate-600">{item.answer}</p></details>)}</div>
        <p className="mt-8 text-center text-sm text-slate-600">Learn more about public-data research in the <Link href="/guides" className="font-semibold text-indigo-600 hover:text-indigo-700">ScanInsta guides →</Link></p>
      </section>

      <section data-section="bottom-cta" className="container-page py-14"><div className="rounded-3xl bg-gradient-to-br from-indigo-600 to-violet-600 px-6 py-14 text-center"><h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">{freeTierEnabled ? "Start free — no signup" : "Get started — no signup"}</h2><p className="mt-3 text-sm text-indigo-100">{freeTierEnabled ? "3 lookups a day, free · no card required" : "Paid plans start at $9/month"}</p><div className="mt-7 flex flex-wrap justify-center gap-4"><a href="#post-search" className="rounded-xl bg-white px-7 py-3 font-semibold text-indigo-700 shadow-sm hover:bg-indigo-50">Start now</a><Link href="/pricing" className="rounded-xl border border-white/30 px-7 py-3 font-semibold text-white hover:bg-white/10">See pricing →</Link></div><Link href="/" className="mt-5 inline-flex text-sm font-semibold text-indigo-100 hover:text-white">View a full profile →</Link></div></section>
    </>
  );
}
