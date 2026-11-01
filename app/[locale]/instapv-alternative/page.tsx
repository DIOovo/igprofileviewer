import type { Metadata } from "next";
import Link from "next/link";
import JsonLd from "@/components/JsonLd";
import { localizedPath } from "@/lib/auth/paths";
import { buildPageMetadata } from "@/lib/i18n/page-metadata";
import { ogImage, site } from "@/lib/site";

const title = "InstaPV Down? What Happened & 5 Working Alternatives";
const description =
  "instapv.com no longer loads. Here's what happened to InstaPV, which domain is official, and 5 working alternatives — free, no Instagram login.";
const path = "/instapv-alternative" as const;

const faqItems = [
  {
    question: "Does InstaPV still work?",
    answer:
      "instapv.com returned HTTP 530 with error code 1016 in a November 1, 2026 check, so the original address was unavailable at that moment. Other sites using the name had accessible pages, but that alone does not establish which site, if any, is the verified successor.",
  },
  {
    question: "Is InstaPV safe?",
    answer:
      "That depends on the exact domain and its current behavior, and we cannot promise any third-party viewer is safe. Never give your Instagram password or authentication codes to a public viewer; check a site's privacy policy and payment terms before paying.",
  },
  {
    question: "What happened to InstaPV?",
    answer:
      "The documented observation is that instapv.com returned HTTP 530 and showed error code 1016 on November 1, 2026. That does not establish why, and we are not claiming the service closed or changed domains.",
  },
  {
    question: "Is there a new InstaPV website?",
    answer:
      "Several websites make competing claims about the InstaPV name: instapv.ai says it is the only official domain, pvstory.com states a historical relationship with the earlier InstaPV, and instapviewer.com uses the name on a different domain. Ownership is not independently verified.",
  },
  {
    question: "Does InstaPV show who viewed my profile?",
    answer:
      "No. Instagram does not give ordinary profile owners a verified list of everyone who visited their profile, and no public viewer can produce one. Story viewer lists cover individual stories, not profile visits.",
  },
  {
    question: "Is instapviewer.com the same as InstaPV?",
    answer:
      "instapviewer.com uses the InstaPV name and describes itself as an InstaPV-style viewer on a different domain than instapv.com. It is not confirmed as the original service, and we are not calling it a scam.",
  },
  {
    question: "Can I see private accounts with these tools?",
    answer:
      "No. Private Instagram content is restricted to authorized followers through Instagram's own access controls. Public viewers cannot bypass those restrictions.",
  },
  {
    question: "Why is InstaPV showing Error 1016?",
    answer:
      "Error 1016 is commonly associated with an origin DNS resolution problem at Cloudflare. It means the site was not being reached normally at that moment, and it does not, by itself, explain the cause or predict whether the site will return.",
  },
] as const;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return buildPageMetadata({
    locale: locale as any,
    path,
    title,
    description,
    openGraph: { type: "article", images: [ogImage] },
    twitter: { images: [ogImage.url] },
  });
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
  const pricingPath = localizedPath(locale, "/pricing");

  const articleSchema = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: title,
    description,
    datePublished: "2026-11-01",
    dateModified: "2026-11-01",
    mainEntityOfPage: canonicalUrl,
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
              Updated November 1, 2026
            </p>
            <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl">
              InstaPV Is Down — What Happened and What Still Works
            </h1>
            <p className="mt-6 text-lg leading-8 text-slate-600">
              If you&apos;re trying to open instapv.com and getting an error, you&apos;re not alone in looking for another way to view public Instagram content. On November 1, 2026, a check of instapv.com returned HTTP 530, showing only &quot;error code: 1016&quot; instead of the viewer. The original address was unavailable during that check — not necessarily that the service has permanently closed.
            </p>
            <p className="mt-4 text-base leading-7 text-slate-600">
              Meanwhile, several websites connected to the InstaPV name are accessible, and they make competing claims about which one is official.
            </p>
          </header>

          <div className="mt-12 space-y-14 text-base leading-7 text-slate-600">
            <section>
              <SectionTitle>What Happened to InstaPV?</SectionTitle>
              <Paragraph>InstaPV was a browser-based viewer for public Instagram profiles, stories, posts, and follower information. If you used instapv.com, you may remember entering a public username and browsing content without opening the Instagram app.</Paragraph>
              <Paragraph>During the November 1, 2026 check, instapv.com returned HTTP 530 and showed &quot;error code: 1016&quot;; the normal site did not load.</Paragraph>
              <Paragraph>Error 1016 commonly indicates an origin DNS resolution problem at Cloudflare. But the error alone doesn&apos;t explain why: it doesn&apos;t prove the operators shut down, changed domains, or discontinued the product.</Paragraph>
            </section>

            <section>
              <SectionTitle>Which InstaPV Domain Is the Official One?</SectionTitle>
              <Paragraph>Several websites now use the InstaPV name. Here is what each site claims and what we observed on November 1, 2026.</Paragraph>
              <Paragraph><ExternalLink href="https://instapv.com/">instapv.com</ExternalLink> is the domain most associated with the original InstaPV name. On November 1, 2026, a request returned HTTP 530 and the page showed only &quot;error code: 1016.&quot; We are not interpreting that result as a permanent shutdown or a deliberate domain change.</Paragraph>
              <Paragraph><ExternalLink href="https://www.instapv.ai/">instapv.ai</ExternalLink> is accessible and presents itself as InstaPV, with the homepage headline &quot;InstaPV View Instagram Stories, Posts &amp; Followers Anonymously.&quot; It lists story, post, reel, highlight, DP, and follower/following viewing tools. Its FAQ says instapv.ai is the only official domain — that is instapv.ai&apos;s own claim, not independently verified by us.</Paragraph>
              <Paragraph><ExternalLink href="https://pvstory.com/">pvstory.com</ExternalLink> is accessible and presents &quot;Story and followers viewer&quot; as its headline, with four feature areas: Stories Explorer, Followers Tracker, Post Insights, and Profile Viewer. It states a historical relationship with the earlier InstaPV that we cannot independently verify.</Paragraph>
              <Paragraph><ExternalLink href="https://www.instapviewer.com/">instapviewer.com</ExternalLink> is accessible and uses the InstaPV name, with the title &quot;InstaPV – Free Instagram Profile Viewer | IG Story Viewer.&quot; It describes itself as an InstaPV-style anonymous viewer on a domain that is not instapv.com; we neither treat it as official nor call it a scam.</Paragraph>
              <ResponsiveTable headers={["Domain", "What the website claims", "What was observed"]} rows={[
                ["instapv.com", "The domain long associated with the InstaPV name", "HTTP 530 with error code 1016 on Nov 1, 2026; the viewer did not load"],
                ["instapv.ai", "Says in its FAQ that instapv.ai is the only official domain", "Site accessible; presents multiple tools including story, profile, and follower viewers"],
                ["pvstory.com", "States a historical relationship with the earlier InstaPV", "Site accessible; presents four tool areas"],
                ["instapviewer.com", "Uses the InstaPV name and describes itself as an InstaPV-style viewer", "Site accessible; separate domain from instapv.com"],
              ]} />
              <Paragraph>In an expert-provided search snapshot for &quot;instapv,&quot; pvstory.com ranked first and instapviewer.com second — one moment, not a permanent ranking.</Paragraph>
              <Paragraph>If you previously paid for InstaPV, check your original receipt before assuming an account or subscription transfers between domains.</Paragraph>
              <Paragraph><strong className="text-slate-900">We do not judge which party is the &quot;real official InstaPV&quot;; we only list each party&apos;s public claims and our observed results.</strong></Paragraph>
            </section>

            <section>
              <SectionTitle>Does InstaPV Still Work in 2026?</SectionTitle>
              <Paragraph><strong className="text-slate-900">instapv.com:</strong> failed the November 1, 2026 check with HTTP 530 and error code 1016; its future availability isn&apos;t established by that result.</Paragraph>
              <Paragraph><strong className="text-slate-900">instapv.ai, pvstory.com, and instapviewer.com:</strong> each had an accessible website advertising a viewing service — that confirms they present services, not continuity with instapv.com. An available homepage doesn&apos;t guarantee that every Instagram query will work, so verify current limits before paying.</Paragraph>
            </section>

            <section>
              <SectionTitle>5 Working InstaPV Alternatives Compared</SectionTitle>
              <Paragraph>The five websites below have accessible public pages describing Instagram viewing functionality. HTTP 200 is not the same as a successful Instagram lookup, so anything we could not verify from the published pages is marked Not verified.</Paragraph>
              <ResponsiveTable
                headers={["Tool", "Login required", "Free daily limit", "Stories", "Profiles", "Highlights", "Comments", "Followers & Following", "Recent followed", "Private accounts"]}
                rows={[
                  ["ScanInsta", "ScanInsta email sign-in", "1 free lookup per tool per UTC day", "Supported", "Supported", "Supported; free list only, detail uses Credits", "Supported; free first page", "Not supported", "Not supported", "Not supported"],
                  ["Dumpor", "No login claimed", "No published cap; advertises free use", "Yes", "Yes", "Yes", "Not verified", "Advertised (ratio analysis)", "Not verified", "No"],
                  ["DolphinRadar", "No login for some tools; account for tracking", "Not verified", "Yes", "Yes", "Yes", "Advertised", "Yes", "Advertised (changes across check-ins)", "Not verified"],
                  ["Inflact", "No Instagram login; Inflact account for more", "Published: 1 profile & 3 content views/day", "Yes", "Yes", "Yes", "Advertised (in paid plans)", "Advertised (paid plans)", "Not verified", "No"],
                  ["StoriesIG", "No login claimed", "No limit claimed", "Yes", "Yes", "Yes", "Not verified", "Not verified", "Not verified", "No"],
                ]}
              />
              <Paragraph>Two columns are easy to confuse. Followers &amp; Following means browsing the account lists of a public profile; Recent followed means detecting newly followed accounts over time. ScanInsta shows follower and following counts, but not full lists or recent-followed tracking, so both stay Not supported.</Paragraph>

              <Alternative number="1" title="ScanInsta — for predictable free daily lookups">
                <Paragraph><Link href={profilePath} className="font-semibold text-indigo-600 hover:text-indigo-700">ScanInsta</Link> is an independent Instagram viewing service and the publisher of this guide, with separate tools for public profiles, posts, active stories, highlights, and comments.</Paragraph>
                <Paragraph>After signing in with your email — not your Instagram account — you get one free lookup per tool per UTC day. The free Highlights lookup covers the list (opening a highlight is a separate paid lookup) and the free Comment Viewer lookup covers the first page, with extra pages charged in Credits. ScanInsta does not browse follower lists or track recent follows.</Paragraph>
              </Alternative>

              <Alternative number="2" title="Dumpor — for a free, no-login story and profile browser">
                <Paragraph><ExternalLink href="https://dumpor.io/">Dumpor</ExternalLink> advertises a no-login viewer for public stories, reels, profiles, and highlights, plus follower/following ratio analysis; its FAQ says only public profiles are supported. It advertises free use without a published cap, using absolute-sounding phrases. Those are Dumpor&apos;s own claims, which we have not verified — no tool can guarantee complete anonymity — and we found no clearly published comment tool, so Comments says Not verified.</Paragraph>
              </Alternative>

              <Alternative number="3" title="DolphinRadar — for follower tracking and analysis">
                <Paragraph><ExternalLink href="https://www.dolphinradar.com/">DolphinRadar</ExternalLink> positions itself as an Instagram tracker and analyzer. Its pages advertise story viewing without login, profile search, downloading, comment browsing, and follower and following viewers, plus account-based plans for continuous tracking. It advertises recent follows and unfollows from public data check-ins — changes between observations, not a verified record of the exact follow moment. Its free daily limits were not clearly published, so that column says Not verified.</Paragraph>
              </Alternative>

              <Alternative number="4" title="Inflact — for a published free daily limit">
                <Paragraph><ExternalLink href="https://inflact.com/instagram-profile-viewer/">Inflact&apos;s Instagram Profile Viewer</ExternalLink> advertises viewing any public account&apos;s posts, reels, stories, and highlights without an Instagram account, with a published free daily limit of 1 profile and 3 content views; it states that private profiles cannot be accessed. Premium plans lift those limits and add story tracking plus follower, likes, and comments analytics; we have not verified those tracking features, so related columns say Advertised or Not verified.</Paragraph>
              </Alternative>

              <Alternative number="5" title="StoriesIG — for straightforward story and highlight viewing">
                <Paragraph><ExternalLink href="https://storiesig.com/en">StoriesIG</ExternalLink> advertises watching and downloading public stories, reels, and highlights without any Instagram login; its FAQ says it is completely free, with no published limit and no signup, and it advertises profile pictures and bios. Its pages don&apos;t clearly establish a comment tool, follower lists, or recent-followed tracking, so those columns say Not verified.</Paragraph>
              </Alternative>

              <p className="mt-8 rounded-2xl border border-indigo-100 bg-indigo-50 p-5 text-slate-700">
                <strong className="text-slate-900">Which should you choose?</strong> For a known free daily allowance, start with ScanInsta. For a no-login story and profile browser, investigate Dumpor or StoriesIG. For follower analysis, compare DolphinRadar&apos;s tracking plans with Inflact&apos;s published free limits.
              </p>
            </section>

            <section>
              <SectionTitle>Why Anonymous IG Viewers Keep Changing Domains</SectionTitle>
              <Paragraph>Anonymous Instagram viewers operate where access to public content can change. A post visible in the Instagram app doesn&apos;t necessarily mean every third-party site can retrieve it reliably; requests may fail because of access restrictions, rate limits, expired content, provider issues, or technical changes.</Paragraph>
              <Paragraph>Website operators also encounter domain, hosting, and DNS problems, which is why a familiar tool may become unreachable, reappear under another address, or face similarly named sites competing for the same search terms.</Paragraph>
              <Paragraph>But don&apos;t jump from that general pattern to a specific explanation for InstaPV. The documented 530/1016 error is evidence of a failed request to instapv.com, not proof of an intentional domain migration, and each site&apos;s statements about the InstaPV name are evidence that the site made them, not independent verification of ownership or history. Bookmark a website only after it performs the task you need, and keep your receipt noting the exact domain where you paid.</Paragraph>
            </section>

            <section>
              <SectionTitle>Is It Safe to Use InstaPV or Its Copies?</SectionTitle>
              <Paragraph>Evaluate a viewer&apos;s behavior rather than relying on its name or claims of being official.</Paragraph>
              <p className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-5 font-semibold text-slate-900">
                Do not provide your Instagram password, authentication code, recovery code, or session cookie to an unrelated public-content viewer.
              </p>
              <Paragraph>If a site only reads publicly available content, it normally doesn&apos;t need your Instagram credentials. A separate email sign-in for the viewer&apos;s own account is different — ScanInsta requires its own email login for free daily allowances, but not your Instagram login.</Paragraph>
              <p className="mt-4">Before using any viewer:</p>
              <ul className="mt-4 list-disc space-y-2 pl-6">
                <li>Check the precise domain in your address bar.</li>
                <li>Understand whether you&apos;re using a free allowance, paid Credits, or a subscription.</li>
                <li>Read cancellation and refund conditions before purchasing.</li>
                <li>Don&apos;t assume a website guarantees complete privacy just because it uses the word &quot;anonymous.&quot;</li>
              </ul>
              <Paragraph>No tool can legitimately remove certain limits: an anonymous public viewer cannot unlock a private Instagram account, reveal restricted Close Friends stories, or show who visited your Instagram profile.</Paragraph>
              <Paragraph>Instagram does not provide ordinary profile owners with a general list of everyone who viewed their profile, and a site claiming to expose that list is not providing verified information.</Paragraph>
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
              <p className="mt-4 leading-7 text-indigo-100">If instapv.com isn&apos;t loading and you just want to look up a public Instagram account, start with an independent viewer instead of determining which disputed domain is official.</p>
              <p className="mt-4 leading-7 text-indigo-100">Visit ScanInsta, sign in with your email, and pick the tool that matches your task. Your daily free lookup covers a public profile, post, active stories, highlights list, or first comment page.</p>
              <p className="mt-4 leading-7 text-indigo-100">Additional lookups use Credits, with plan prices published before you purchase. No app install and no Instagram connection needed.</p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link href={profilePath} className="rounded-xl bg-white px-5 py-3 text-sm font-semibold text-indigo-700 hover:bg-indigo-50">Instagram Profile Viewer</Link>
                <Link href={storyPath} className="rounded-xl border border-white/30 px-5 py-3 text-sm font-semibold text-white hover:bg-white/10">Anonymous Instagram Story Viewer</Link>
                <Link href={highlightsPath} className="rounded-xl border border-white/30 px-5 py-3 text-sm font-semibold text-white hover:bg-white/10">Instagram Highlights Viewer</Link>
                <Link href={pricingPath} className="rounded-xl border border-white/30 px-5 py-3 text-sm font-semibold text-white hover:bg-white/10">ScanInsta Pricing</Link>
              </div>
            </section>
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
