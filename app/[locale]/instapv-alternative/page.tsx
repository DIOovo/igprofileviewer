import type { Metadata } from "next";
import Link from "next/link";
import JsonLd from "@/components/JsonLd";
import { localizedPath } from "@/lib/auth/paths";
import { buildPageMetadata } from "@/lib/i18n/page-metadata";
import { ogImage, site } from "@/lib/site";

const title = "InstaPV Down? What Happened & 5 Working Alternatives";
const description =
  "instapv.com no longer loads. Here's what happened to InstaPV, which domains claim to be official, and 5 working alternatives — free, no Instagram login.";
const path = "/instapv-alternative" as const;

const rdapInstapvCom = "https://rdap.verisign.com/com/v1/domain/instapv.com";
const rdapPvstoryCom = "https://rdap.verisign.com/com/v1/domain/pvstory.com";
const rdapInstapvAi = "https://rdap.identitydigital.services/rdap/domain/instapv.ai";

const faqItems = [
  {
    question: "Does InstaPV still work?",
    answer:
      "instapv.com returned HTTP 530 with error code 1016 on November 1, 2026, and a same-day re-check could not load it. Other sites using the name had accessible homepages, which does not establish a verified successor.",
  },
  {
    question: "Is InstaPV safe?",
    answer:
      "That depends on the exact domain and its behavior; we cannot promise any third-party viewer is safe. Never give a public viewer your Instagram password or authentication codes; check the site's privacy policy and payment terms before paying.",
  },
  {
    question: "What happened to InstaPV?",
    answer:
      "The documented observation is that instapv.com returned HTTP 530 and showed error code 1016 on November 1, 2026; that does not establish why, and we are not claiming the service closed or changed domains.",
  },
  {
    question: "Which InstaPV website is real?",
    answer:
      "Several websites make competing claims: instapv.ai's FAQ says the only official domain is instapv.ai, and pvstory.com's notice says PV Story was formerly InstaPV. Both are self-descriptions; ownership is not verified.",
  },
  {
    question: "Is PV Story the real InstaPV?",
    answer:
      "PV Story publishes that claim in its own History notice, dated 2026-02-11. It is PV Story's statement, not independent proof of ownership, and we do not rule on it either way.",
  },
  {
    question: "Does InstaPV show who viewed my profile?",
    answer:
      "No. Instagram does not give ordinary profile owners a verified list of everyone who visited their profile, and no public viewer can produce one. Story viewer lists cover individual stories, not profile visits.",
  },
  {
    question: "Can I see private accounts with these tools?",
    answer:
      "No. Private Instagram content is restricted to authorized followers through Instagram's own access controls. Public viewers cannot bypass those restrictions.",
  },
  {
    question: "Why is InstaPV showing Error 1016?",
    answer:
      "Error 1016 is commonly associated with an origin DNS resolution problem at Cloudflare. It means the site was not being reached normally at that moment; it does not by itself explain the cause or predict whether the site will return.",
  },
] as const;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const metadata = await buildPageMetadata({
    locale: locale as any,
    path,
    title,
    description,
    openGraph: { type: "article", images: [ogImage] },
    twitter: { images: [ogImage.url] },
  });
  if (locale !== "en") {
    metadata.alternates = { canonical: `${site.url}${path}` };
  }
  return metadata;
}

export default function InstaPvAlternativePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  return <PageContent params={params} />;
}

async function PageContent({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const canonicalUrl = `${site.url}${localizedPath(locale, path)}`;
  const profilePath = localizedPath(locale, "/");
  const storyPath = localizedPath(locale, "/anonymous-story-viewer");
  const highlightsPath = localizedPath(locale, "/highlights-viewer");
  const commentPath = localizedPath(locale, "/comment-viewer");
  const postPath = localizedPath(locale, "/post-viewer");
  const pricingPath = localizedPath(locale, "/pricing");

  const articleSchema = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: title,
    description,
    datePublished: "2026-11-01",
    dateModified: "2026-11-01",
    mainEntityOfPage: `${site.url}${path}`,
    author: { "@type": "Organization", name: site.name, url: site.url },
    publisher: { "@type": "Organization", name: site.name, url: site.url },
  };
  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqItems.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer },
    })),
  };
  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${site.url}${profilePath}` },
      { "@type": "ListItem", position: 2, name: "InstaPV alternatives", item: canonicalUrl },
    ],
  };

  return (
    <>
      <JsonLd data={[articleSchema, faqSchema, breadcrumbSchema]} />
      <article className="container-page py-12 sm:py-16">
        <div className="mx-auto max-w-4xl">
          <header className="max-w-3xl">
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-indigo-600">
              Updated November 2, 2026
            </p>
            <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl">
              InstaPV Is Down — What Happened and What Still Works
            </h1>
            <p className="mt-6 text-lg leading-8 text-slate-600">
              If you&apos;re trying to open instapv.com and getting an error, you&apos;re not alone. A November 1, 2026 check of instapv.com returned HTTP 530 with only &quot;error code: 1016&quot; instead of the viewer; a same-day re-check could not load the site either. That record covers those checks only — it doesn&apos;t say the service is gone forever.
            </p>
            <p className="mt-4 text-base leading-7 text-slate-600">
              Several other sites use the InstaPV name and make competing claims about which one is official. This page lists their statements, dates, and observed availability — plus five working alternatives.
            </p>
          </header>

          <div className="mt-12 space-y-14 text-base leading-7 text-slate-600">
            <section>
              <SectionTitle>What Happened to InstaPV?</SectionTitle>
              <Paragraph>InstaPV was a browser-based viewer for public Instagram profiles, stories, posts, and follower information; you entered a public username and browsed content without the Instagram app.</Paragraph>
              <Paragraph>On November 1, 2026, instapv.com returned HTTP 530 and showed &quot;error code: 1016&quot;; a same-day re-check could not load it. Error 1016 is commonly associated with an origin DNS problem at Cloudflare. We are not interpreting that result: it doesn&apos;t prove a shutdown, domain change, or discontinued product.</Paragraph>
            </section>

            <section>
              <SectionTitle>Which InstaPV Domain Is Official? Three Claims, One Timeline</SectionTitle>
              <Paragraph>Registration dates are one of the few verifiable facts here. A registration date marks when a domain was created — not when a website launched or a company formed.</Paragraph>
              <ul className="mt-4 list-disc space-y-2 pl-6">
                <li><strong className="text-slate-900">2024-01-21</strong> — instapv.com (<ExternalLink href={rdapInstapvCom}>WHOIS record</ExternalLink>)</li>
                <li><strong className="text-slate-900">2026-02-10</strong> — pvstory.com (<ExternalLink href={rdapPvstoryCom}>WHOIS record</ExternalLink>)</li>
                <li><strong className="text-slate-900">2026-05-04</strong> — instapv.ai (<ExternalLink href={rdapInstapvAi}>WHOIS record</ExternalLink>)</li>
              </ul>
              <Paragraph>instapviewer.com (registration date not verifiable via public WHOIS) is introduced separately below.</Paragraph>
              <Paragraph><ExternalLink href="https://instapv.com/">instapv.com</ExternalLink> is the domain most associated with the original InstaPV name. Its 2024-01-21 registration also appears in a <ExternalLink href="https://www.ipaddress.com/website/instapv.com/">third-party WHOIS page</ExternalLink>, and the authoritative <ExternalLink href={rdapInstapvCom}>RDAP record</ExternalLink> lists an expiration date of 2030-01-21. Observed on November 1, 2026: HTTP 530 with error code 1016, then unreachable on re-check. The page itself made no readable claim.</Paragraph>
              <Paragraph><ExternalLink href="https://pvstory.com/">pvstory.com</ExternalLink> (registered 2026-02-10, also listed by <ExternalLink href="https://hypestat.com/info/pvstory.com">Hypestat</ExternalLink>) is accessible. Its History notice, dated 2026-02-11, says the site changed domains &quot;due to circumstances beyond our control,&quot; that PV Story was formerly InstaPV, and that pvstory.com is its only official domain (<ExternalLink href="https://pvstory.com/">history notice</ExternalLink>). Those are PV Story&apos;s own statements, not verified ownership history. Observed: its homepage presents four tool areas — Stories Explorer, Followers Tracker, Post Insights, Profile Viewer.</Paragraph>
              <Paragraph><ExternalLink href="https://www.instapv.ai/">instapv.ai</ExternalLink> (registered 2026-05-04, also listed by <ExternalLink href="https://www.scamadviser.com/check-website/instapv.ai">ScamAdviser</ExternalLink>) is accessible. Its FAQ states: &quot;The only official domain is instapv.ai&quot; (<ExternalLink href="https://www.instapv.ai/support/faq">FAQ</ExternalLink>) — that is instapv.ai&apos;s own claim. It advertises Story Viewer, Recent Followed Tracker, Posts &amp; Reels, Highlights, DP Viewer, Followers Viewer, and Following Viewer; advertised does not mean verified.</Paragraph>
              <Paragraph><ExternalLink href="https://instapviewer.com/">instapviewer.com</ExternalLink> is a different domain that uses the InstaPV name. Its own article acknowledges: &quot;Multiple websites currently use the InstaPV name&quot; (<ExternalLink href="https://instapviewer.com/">article</ExternalLink>). The site has a login and subscription system; its published user and query counts are self-published marketing figures we do not repeat. We neither treat it as official nor call it a scam.</Paragraph>

              <Paragraph>The table separates an accessible homepage from advertised and tested features. Nothing here was tested with a real Instagram query; HTTP 200 means the homepage loaded, nothing more.</Paragraph>
              <ResponsiveTable headers={["Domain", "Registered", "HTTP status", "Stories", "Profiles", "Highlights", "Follower tracking", "Login required"]} rows={[
                ["instapv.com", "2024-01-21", "530 / unreachable (Nov 1, 2026)", "Unavailable / Not tested", "Unavailable / Not tested", "Unavailable / Not tested", "Unavailable / Not tested", "Not assessed"],
                ["pvstory.com", "2026-02-10", "200 (homepage)", "Advertised", "Advertised", "Advertised", "Advertised", "Not verified"],
                ["instapv.ai", "2026-05-04", "200 (homepage)", "Advertised", "Advertised", "Advertised", "Advertised", "No Instagram login (advertised)"],
                ["instapviewer.com", "registration date not verifiable via public WHOIS", "200 (homepage)", "Advertised", "Advertised", "Advertised", "Not verified", "Login and subscription system"],
              ]} />
              <Paragraph><strong className="text-slate-900">We do not judge which party is the &quot;real official InstaPV&quot;; we only list their public statements, domain registration dates, and observed availability so you can make your own assessment.</strong></Paragraph>
            </section>

            <section>
              <SectionTitle>Does InstaPV Still Work in 2026? (Tested 2026-11-01)</SectionTitle>
              <Paragraph><strong className="text-slate-900">instapv.com:</strong> no. It returned HTTP 530 with error code 1016 on November 1, 2026, and a same-day re-check could not load it; future availability isn&apos;t established.</Paragraph>
              <Paragraph><strong className="text-slate-900">instapv.ai, pvstory.com, and instapviewer.com:</strong> their homepages loaded on November 1, 2026. That confirms accessible websites — not successful Instagram lookups.</Paragraph>
            </section>

            <section>
              <SectionTitle>5 Working Alternatives Compared</SectionTitle>
              <Paragraph>The five websites below have accessible public pages describing Instagram viewing functionality. HTTP 200 is not the same as a successful Instagram lookup, so anything we could not verify is marked Not verified.</Paragraph>
              <ResponsiveTable
                headers={["Tool", "Login required", "Free daily limit", "Stories", "Profiles", "Highlights", "Comments", "Followers & Following", "Recent followed", "Private accounts"]}
                rows={[
                  ["ScanInsta", "ScanInsta email sign-in", "1 free lookup per tool per UTC day", "Supported", "Supported", "Supported; free list only, detail uses Credits", "Supported; free first page", "Not supported", "Not supported", "Not supported"],
                  ["Dumpor", "No login claimed", "No published cap; advertises free use", "Yes", "Yes", "Yes", "Not verified", "Advertised (ratio analysis)", "Not verified", "No"],
                  ["DolphinRadar", "No login for some tools; account for tracking", "Not verified", "Yes", "Yes", "Yes", "Advertised", "Yes", "Advertised (changes across check-ins)", "Not verified"],
                  ["Inflact", "No Instagram login; Inflact account for more", "Published: 1 profile view/day (7 total); 7 content views/day; no downloads", "Yes", "Yes", "Yes", "Advertised (in paid plans)", "Advertised (paid plans)", "Not verified", "No"],
                  ["StoriesIG", "No login claimed", "No limit claimed", "Yes", "Yes", "Yes", "Not verified", "Not verified", "Not verified", "No"],
                ]}
              />
              <Paragraph>Two columns are easy to confuse: Followers &amp; Following means browsing a profile&apos;s account lists; Recent followed means detecting newly followed accounts over time. ScanInsta shows counts, not full lists or recent-follow tracking, so both stay Not supported.</Paragraph>

              <Alternative number="1" title="ScanInsta — for predictable free daily lookups">
                <Paragraph><Link href={profilePath} className="font-semibold text-indigo-600 hover:text-indigo-700">ScanInsta</Link> is an independent Instagram viewing service and the publisher of this guide, with separate tools for public profiles, posts, active stories, highlights, and comments.</Paragraph>
                <Paragraph>After signing in with your email — not your Instagram account — you get one free lookup per tool per UTC day. The free Highlights lookup covers the list (opening a highlight is a separate paid lookup) and the free Comment Viewer lookup covers the first page; extra pages use Credits.</Paragraph>
              </Alternative>

              <Alternative number="2" title="Dumpor — for a free, no-login story and profile browser">
                <Paragraph><ExternalLink href="https://dumpor.io/">Dumpor</ExternalLink> advertises a no-login viewer for public stories, reels, profiles, and highlights, plus follower/following ratio analysis; its FAQ says only public profiles are supported. It advertises free use without a published cap. Those are Dumpor&apos;s own claims — no tool can guarantee complete anonymity — and we found no clearly published comment tool, so Comments says Not verified.</Paragraph>
              </Alternative>

              <Alternative number="3" title="DolphinRadar — for follower tracking and analysis">
                <Paragraph><ExternalLink href="https://www.dolphinradar.com/">DolphinRadar</ExternalLink> positions itself as an Instagram tracker; its pages advertise story viewing without login, downloading, comment browsing, and follower and following viewers, plus paid plans for continuous tracking.</Paragraph>
                <Paragraph>DolphinRadar&apos;s own blog is careful about recent-follow data: &quot;List order does not establish follow dates,&quot; and displayed times show when an account first appeared in DolphinRadar&apos;s results, not its exact Instagram follow time (<ExternalLink href="https://blog.dolphinradar.com/instagram-tracking-blog/instagram-recent-follows-dolphinradar-s-september-update">blog post</ExternalLink>). Its free daily limits were not clearly published, so that column says Not verified.</Paragraph>
              </Alternative>

              <Alternative number="4" title="Inflact — for a published free daily limit">
                <Paragraph><ExternalLink href="https://inflact.com/instagram-profile-viewer/">Inflact&apos;s Instagram Profile Viewer</ExternalLink> advertises viewing any public account&apos;s posts, reels, stories, and highlights without an Instagram account, with a free daily limit published in its pricing table (checked November 2, 2026) as 1 profile view per day, capped at 7 free profile views in total, and 7 content views per day; content downloads are not included in the free tier. Premium plans lift those limits to Unlimited, are listed at $7.8/month, and add story tracking plus follower, likes, and comments analytics; we have not verified those features, so related columns say Advertised or Not verified.</Paragraph>
              </Alternative>

              <Alternative number="5" title="StoriesIG — for straightforward story and highlight viewing">
                <Paragraph><ExternalLink href="https://storiesig.com/en">StoriesIG</ExternalLink> advertises watching and downloading public stories, reels, and highlights without any Instagram login; its FAQ says it is completely free, with no limit and no signup. Its pages don&apos;t clearly establish a comment tool, follower lists, or recent-followed tracking, so those columns say Not verified.</Paragraph>
              </Alternative>

              <p className="mt-8 rounded-2xl border border-indigo-100 bg-indigo-50 p-5 text-slate-700">
                <strong className="text-slate-900">Which should you choose?</strong> For a known free daily allowance, start with ScanInsta. For a no-login story and profile browser, investigate Dumpor or StoriesIG. For follower analysis, compare DolphinRadar&apos;s tracking plans with Inflact&apos;s published free limits.
              </p>
            </section>

            <section>
              <SectionTitle>Why Anonymous IG Viewers Keep Changing Domains</SectionTitle>
              <Paragraph>Anonymous Instagram viewers operate where access to public content can change. A post visible in the Instagram app isn&apos;t necessarily retrievable by every third-party site; requests fail from access restrictions, rate limits, expired content, provider issues, or technical changes.</Paragraph>
              <Paragraph>Operators also face domain, hosting, and DNS problems, so a familiar tool may become unreachable, reappear under another address, or compete with similarly named sites.</Paragraph>
              <Paragraph>But don&apos;t jump from that general pattern to a specific explanation for InstaPV. The documented 530/1016 error is evidence of a failed request to instapv.com, not proof of a domain migration; each site&apos;s statements about the InstaPV name are evidence the site made them, not verification of ownership. Bookmark a website only after it performs the task you need, and note the exact domain where you paid.</Paragraph>
            </section>

            <section>
              <SectionTitle>Is It Safe to Use InstaPV or Its Copies?</SectionTitle>
              <p className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-5 font-semibold text-slate-900">
                Do not provide your Instagram password, authentication code, recovery code, or session cookie to an unrelated public-content viewer.
              </p>
              <Paragraph>A site that only reads publicly available content normally doesn&apos;t need your Instagram credentials; a separate email sign-in is different. ScanInsta requires its own email login for free daily allowances, but not your Instagram login.</Paragraph>
              <p className="mt-4">Before using any viewer:</p>
              <ul className="mt-4 list-disc space-y-2 pl-6">
                <li>Check the precise domain in your address bar.</li>
                <li>Know whether you&apos;re using a free allowance, paid Credits, or a subscription.</li>
                <li>Read cancellation and refund conditions before purchasing.</li>
                <li>Don&apos;t assume a website guarantees complete privacy just because it uses the word &quot;anonymous.&quot;</li>
              </ul>
              <Paragraph>No tool can legitimately remove certain limits: an anonymous public viewer cannot unlock a private Instagram account, reveal restricted Close Friends stories, or show who visited your Instagram profile.</Paragraph>
              <Paragraph>Privacy is more than whether your username appears in a story viewer list; a service may still process your IP address, browser information, search requests, or payment data. Check its published privacy policy.</Paragraph>
            </section>

            <section>
              <SectionTitle>FAQ</SectionTitle>
              <div className="mt-6 space-y-3">
                {faqItems.map((item) => (
                  <details key={item.question} className="rounded-xl border border-slate-200 bg-white shadow-sm">
                    <summary className="cursor-pointer px-5 py-4 font-semibold text-slate-900">{item.question}</summary>
                    <p className="px-5 pb-5 text-sm leading-7 text-slate-600">{item.answer}</p>
                  </details>
                ))}
              </div>
            </section>

            <section className="rounded-3xl bg-gradient-to-br from-indigo-600 to-violet-600 px-6 py-10 text-white sm:px-10">
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Try It Now</h2>
              <p className="mt-4 leading-7 text-indigo-100">If instapv.com isn&apos;t loading and you just want to look up a public Instagram account, start with an independent viewer.</p>
              <p className="mt-4 leading-7 text-indigo-100">Visit ScanInsta, sign in with your email, and pick the tool that matches your task; your daily free lookup covers a public profile, post, active stories, highlights list, or first comment page. Additional lookups use Credits, with prices published before purchase.</p>
              <p className="mt-4 leading-7 text-indigo-100">New here? <Link href={pricingPath} className="font-semibold text-white underline decoration-indigo-300 underline-offset-4 hover:decoration-white">check what a free lookup includes</Link> first.</p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link href={profilePath} className="rounded-xl bg-white px-5 py-3 text-sm font-semibold text-indigo-700 hover:bg-indigo-50">Instagram Profile Viewer</Link>
                <Link href={storyPath} className="rounded-xl border border-white/30 px-5 py-3 text-sm font-semibold text-white hover:bg-white/10">Anonymous Instagram Story Viewer</Link>
                <Link href={highlightsPath} className="rounded-xl border border-white/30 px-5 py-3 text-sm font-semibold text-white hover:bg-white/10">Instagram Highlights Viewer</Link>
                <Link href={commentPath} className="rounded-xl border border-white/30 px-5 py-3 text-sm font-semibold text-white hover:bg-white/10">Instagram Comment Viewer</Link>
                <Link href={postPath} className="rounded-xl border border-white/30 px-5 py-3 text-sm font-semibold text-white hover:bg-white/10">Instagram Post Viewer</Link>
                <Link href={pricingPath} className="rounded-xl border border-white/30 px-5 py-3 text-sm font-semibold text-white hover:bg-white/10">ScanInsta Pricing</Link>
              </div>
            </section>
            <p className="text-sm leading-6 text-slate-600">
              ScanInsta is not affiliated with InstaPV. This guide compares publicly available information and the availability observed on the dates noted above.
            </p>
          </div>
        </div>
      </article>
    </>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{children}</h2>;
}

function Paragraph({ children }: { children: React.ReactNode }) {
  return <p className="mt-4">{children}</p>;
}

function ExternalLink({ href, children }: { href: string; children: React.ReactNode }) {
  return <a href={href} target="_blank" rel="noopener noreferrer" className="font-semibold text-indigo-600 hover:text-indigo-700">{children}</a>;
}

function Alternative({ number, title: itemTitle, children }: { number: string; title: string; children: React.ReactNode }) {
  return (
    <div className="mt-9 border-t border-slate-200 pt-8">
      <h3 className="text-xl font-bold text-slate-900">{number}. {itemTitle}</h3>
      {children}
    </div>
  );
}

function ResponsiveTable({ headers, rows }: { headers: string[]; rows: string[][] }) {
  return (
    <div className="mt-6 overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
      <table className="w-full min-w-[680px] border-collapse text-left text-sm">
        <thead className="bg-slate-50">
          <tr>{headers.map((header) => <th key={header} className="border-b border-slate-200 px-4 py-3 font-semibold text-slate-900">{header}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.join("|")} className="border-b border-slate-100 last:border-0">
              {row.map((cell, index) => <td key={`${index}-${cell}`} className={`px-4 py-3 align-top ${index === 0 ? "font-semibold text-slate-900" : "text-slate-600"}`}>{cell}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
