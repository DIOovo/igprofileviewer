import type { Metadata } from "next";
import Link from "next/link";
import JsonLd from "@/components/JsonLd";
import { localizedPath } from "@/lib/auth/paths";
import { buildPageMetadata } from "@/lib/i18n/page-metadata";
import { ogImage, site } from "@/lib/site";

const title = "InstaPV Down? What Happened & 5 Working Alternatives";
const description =
  "InstaPV.com is unavailable. Review what happened, the competing domain claims, and five public Instagram viewer alternatives that still have accessible websites.";
const path = "/instapv-alternative" as const;

const faqItems = [
  {
    question: "Does InstaPV still work?",
    answer:
      "The original instapv.com returned HTTP 530 with Error 1016 in a November 1, 2026 check. Other websites, including instapv.ai and pvstory.com, have accessible public pages advertising Instagram viewing. Their existence does not establish that either is the verified successor to the original service.",
  },
  {
    question: "Is InstaPV safe?",
    answer:
      "Safety depends on the exact domain, its current behavior, and the information it requests. Do not enter your Instagram password or authentication code into a third-party public viewer. Check the privacy policy, payment terms, and website address before using paid features.",
  },
  {
    question: "What happened to InstaPV?",
    answer:
      "The original domain was unavailable during the documented check. Instapv.ai claims to be the only official InstaPV site, while pvstory.com published a notice stating that PV Story was formerly InstaPV. There is not enough independent evidence here to explain the original domain's failure or verify either exclusive claim.",
  },
  {
    question: "InstaPV new website — which one is real?",
    answer:
      "Both instapv.ai and pvstory.com make competing claims. Their own announcements should not be treated as independent proof. If you need to recover a previous purchase, consult the original transaction records instead of assuming the sites share accounts.",
  },
  {
    question: "Does InstaPV show who viewed my profile?",
    answer:
      "No public Instagram viewer can show a verified list of everyone who visited your Instagram profile. That is different from Instagram's story viewer lists, which concern individual stories and their viewers.",
  },
  {
    question: "Can InstaPV see private accounts?",
    answer:
      "No. If an Instagram account is private, its restricted content is available only to authorized followers through Instagram's access controls. Public viewing tools cannot bypass those restrictions.",
  },
  {
    question: "Is there a free InstaPV alternative without an Instagram login?",
    answer:
      "Yes. Several independent viewers advertise browsing of public Instagram content without Instagram credentials. ScanInsta offers one free lookup per tool per UTC day after you sign in to ScanInsta by email. Other services advertise different free limits, so check each one before relying on it.",
  },
  {
    question: "Why is InstaPV showing Error 1016?",
    answer:
      "Error 1016 is commonly associated with an origin DNS resolution problem. It means the website is not being reached normally at that moment. It does not, by itself, tell you whether the problem will be fixed or whether the operator intentionally moved domains.",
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
              If you&apos;re trying to open instapv.com and getting an error, you&apos;re not alone in looking for another way to view public Instagram content. On November 1, 2026, a check of instapv.com returned HTTP 530, showing only &quot;error code: 1016&quot; instead of the viewer. That means the original address was unavailable during that check, not necessarily that the service has permanently closed.
            </p>
            <p className="mt-4 text-base leading-7 text-slate-600">
              Meanwhile, instapv.ai and pvstory.com are accessible websites making competing claims about InstaPV&apos;s identity. Here&apos;s what you can verify, what remains uncertain, and which alternatives you can try.
            </p>
          </header>

          <div className="mt-12 space-y-14 text-base leading-7 text-slate-600">
            <section>
              <SectionTitle>What Happened to InstaPV?</SectionTitle>
              <Paragraph>InstaPV was known as a browser-based viewer for public Instagram profiles, stories, posts, and follower information. If you previously used instapv.com, you may remember entering a public username and browsing available content without opening the Instagram app.</Paragraph>
              <Paragraph>The situation changed for visitors using the original domain. During the November 1, 2026 check, instapv.com returned:</Paragraph>
              <ul className="mt-4 list-disc space-y-2 pl-6">
                <li><strong className="text-slate-900">HTTP status:</strong> 530</li>
                <li><strong className="text-slate-900">Displayed message:</strong> error code: 1016</li>
                <li><strong className="text-slate-900">Viewer availability:</strong> The normal website interface did not load.</li>
              </ul>
              <Paragraph>Error 1016 commonly indicates an origin DNS resolution problem at Cloudflare. The service&apos;s origin address may be missing, incorrectly configured, or temporarily unresolvable.</Paragraph>
              <Paragraph>But the error alone doesn&apos;t explain why it happened. It doesn&apos;t prove the operators shut down the business, changed domains, lost ownership of the address, or permanently discontinued the product.</Paragraph>
            </section>

            <section>
              <SectionTitle>Which InstaPV Domain Is the Official One?</SectionTitle>
              <Paragraph>This is the confusing part, because two accessible websites make incompatible claims.</Paragraph>
              <Paragraph><ExternalLink href="https://www.instapv.ai/">instapv.ai</ExternalLink> presents itself as InstaPV. Its FAQ says that instapv.ai is the only official domain. The site advertises public profile previews, stories, posts, reels, highlights, and additional features under paid plans.</Paragraph>
              <Paragraph><ExternalLink href="https://pvstory.com/">pvstory.com</ExternalLink> publishes a different explanation. Its February 11, 2026 notice says the service changed domains and identifies PV Story as formerly InstaPV. That notice presents pvstory.com as its official address.</Paragraph>
              <Paragraph>Both statements cannot establish the same exclusive identity without further evidence.</Paragraph>
              <ResponsiveTable headers={["Website", "What it says"]} rows={[
                ["instapv.com", "Returned HTTP 530 / Error 1016 in the November 1 check"],
                ["instapv.ai", "Claims to be the only official InstaPV domain"],
                ["pvstory.com", "Claims PV Story was formerly InstaPV and moved domains on February 11, 2026"],
              ]} />
              <Paragraph>You shouldn&apos;t treat either website&apos;s self-description as independent proof of ownership or succession. Conflicting claims aren&apos;t enough to establish that either website is fraudulent.</Paragraph>
              <Paragraph>If you&apos;re returning to InstaPV because you previously paid for something, use extra care. Check your original receipt, purchase confirmation, and support correspondence before assuming that an account or subscription transfers between domains.</Paragraph>
            </section>

            <section>
              <SectionTitle>Does InstaPV Still Work in 2026?</SectionTitle>
              <Paragraph>The answer depends on which domain you mean.</Paragraph>
              <Paragraph><strong className="text-slate-900">The original instapv.com:</strong> It failed the November 1, 2026 check with HTTP 530 and Error 1016. Its future availability isn&apos;t established by that result.</Paragraph>
              <Paragraph><strong className="text-slate-900">instapv.ai:</strong> Its website is accessible and advertises an active InstaPV viewing service. It describes free public previews and paid access for additional functionality. That confirms the website is presenting a service, but it doesn&apos;t establish continuity with the original domain.</Paragraph>
              <Paragraph><strong className="text-slate-900">pvstory.com:</strong> Its website is accessible and advertises Instagram story, profile, follower, and post-related tools. It also publishes the February 11 domain-change notice. Again, the notice is the website&apos;s own claim.</Paragraph>
              <Paragraph>An available homepage doesn&apos;t guarantee that every Instagram query or feature will work. Choose the tool that supports your task and verify its current limits before paying.</Paragraph>
            </section>

            <section>
              <SectionTitle>5 Working InstaPV Alternatives Compared</SectionTitle>
              <Paragraph>The five websites below have accessible public pages describing Instagram viewing functionality. The comparison reflects published capabilities and limits, not a guarantee that every live Instagram lookup will succeed.</Paragraph>
              <ResponsiveTable
                headers={["Tool", "Login required", "Free daily limit", "Stories", "Profiles", "Highlights", "Comments", "Private accounts"]}
                rows={[
                  ["ScanInsta", "ScanInsta email sign-in; no Instagram login", "1 free lookup per tool/day", "Yes", "Yes", "Free list; detail paid", "Free first page; more with Credits", "No"],
                  ["InstaPV.ai", "No Instagram login", "Limited free previews; exact daily cap unclear", "Paid full viewing", "Yes", "Premium viewing", "Counts; text not yet supported", "No"],
                  ["PV Story", "No account claimed", "Not clearly published", "Advertised", "Advertised", "Feature availability varies", "Post insights advertised", "No"],
                  ["StoriesIG", "No login claimed", "No fixed limit claimed", "Yes", "Public lookup", "Yes", "Not clearly stated", "No"],
                  ["AnonyIG", "No login claimed", "Free use claimed; no exact cap stated", "Yes", "Public lookup", "Yes", "Not clearly stated", "No"],
                ]}
              />

              <Alternative number="1" title="ScanInsta — for predictable free daily lookups">
                <Paragraph><Link href={profilePath} className="font-semibold text-indigo-600 hover:text-indigo-700">ScanInsta</Link> is an independent Instagram viewing service and the publisher of this guide.</Paragraph>
                <Paragraph>If you want to check more than stories, ScanInsta offers separate tools for public profiles, posts, active stories, highlight collections, and comments.</Paragraph>
                <Paragraph>After signing in to ScanInsta with your email, you receive one free lookup per tool per UTC day. This is a ScanInsta sign-in; you don&apos;t have to connect your Instagram account or share your Instagram password.</Paragraph>
                <Paragraph>The free Highlights lookup covers the collection list. Opening an individual highlight is a separate paid lookup. The free Comment Viewer lookup covers the first available comment page, with additional pages charged in Credits.</Paragraph>
              </Alternative>

              <Alternative number="2" title="InstaPV.ai — for a familiar InstaPV-style experience">
                <Paragraph>If you specifically want a website using the InstaPV name, instapv.ai is an obvious place to examine.</Paragraph>
                <Paragraph>Its published materials describe free recent-content previews, profile browsing, and premium features for fuller story playback, highlights, deeper post exploration, and downloads.</Paragraph>
                <Paragraph>Remember that instapv.ai&apos;s official-domain claim remains disputed by pvstory.com&apos;s separate announcement.</Paragraph>
              </Alternative>

              <Alternative number="3" title="PV Story — for a service claiming continuity with InstaPV">
                <Paragraph>The site promotes public story viewing, follower-related information, post insights, and profile viewing. Its February 11 notice explicitly connects its branding to InstaPV.</Paragraph>
                <Paragraph>That makes its history relevant to your search, but the published claim doesn&apos;t independently resolve which domain is official.</Paragraph>
                <Paragraph>Review its current features and any payment requirements directly rather than assuming that an old InstaPV account, purchase, or feature is automatically available.</Paragraph>
              </Alternative>

              <Alternative number="4" title="StoriesIG — for straightforward public story viewing">
                <Paragraph><ExternalLink href="https://storiesig.com/en">StoriesIG</ExternalLink> emphasizes public Instagram stories, highlights, posts, and downloadable media.</Paragraph>
                <Paragraph>Its website describes access without an Instagram account and advertises free browsing without a fixed daily allowance for ordinary personal use.</Paragraph>
                <Paragraph>However, its published information doesn&apos;t clearly establish a dedicated comment-reading tool comparable to ScanInsta&apos;s Comment Viewer.</Paragraph>
              </Alternative>

              <Alternative number="5" title="AnonyIG — for browser-based stories and highlights">
                <Paragraph><ExternalLink href="https://anonyig.com/en2/">AnonyIG</ExternalLink> advertises public story, highlight, and reel viewing without registration.</Paragraph>
                <Paragraph>It presents its service as free to view and download and focuses primarily on browsing public Instagram media.</Paragraph>
                <Paragraph>As with other tools, confirm the actual result for the public account you&apos;re searching. A website&apos;s availability or advertised feature list doesn&apos;t guarantee that every account or media item will load.</Paragraph>
              </Alternative>

              <p className="mt-8 rounded-2xl border border-indigo-100 bg-indigo-50 p-5 text-slate-700">
                <strong className="text-slate-900">Which should you choose?</strong> For a known free daily allowance across several content types, start with ScanInsta. For a familiar InstaPV-branded interface, compare instapv.ai and PV Story while keeping their conflicting claims in mind. For story-focused browsing without a published signup requirement, investigate StoriesIG or AnonyIG.
              </p>
            </section>

            <section>
              <SectionTitle>Why Anonymous IG Viewers Keep Changing Domains</SectionTitle>
              <Paragraph>Anonymous Instagram viewers operate in an environment where access to publicly available content can change. A public Instagram post being visible in the Instagram app doesn&apos;t necessarily mean every third-party website can retrieve it reliably. Requests may fail because of access restrictions, rate limits, expired content, provider issues, or technical changes.</Paragraph>
              <Paragraph>Website operators can also encounter domain, hosting, and DNS problems. That&apos;s why you may see a familiar viewing tool become unreachable, reappear under another address, or have multiple similarly named websites competing for the same search terms.</Paragraph>
              <Paragraph>But don&apos;t jump from that general pattern to a specific explanation for InstaPV. The documented 530/1016 error is evidence of a failed request to instapv.com, not proof of an intentional domain migration. Likewise, the February 11 announcement on PV Story is evidence that PV Story made that claim, not independent verification of its ownership history.</Paragraph>
              <Paragraph>You can reduce confusion by bookmarking a website only after confirming that it performs the task you need. If you use a paid service, retain your receipt and note the exact domain where you purchased access.</Paragraph>
              <Paragraph>And when a site changes addresses, check whether its support information, payment arrangements, and access instructions remain consistent before assuming that your previous purchase still applies.</Paragraph>
            </section>

            <section>
              <SectionTitle>Is It Safe to Use InstaPV or Its Copies?</SectionTitle>
              <Paragraph>You should evaluate the behavior of a viewer rather than relying on its name or claims of being official.</Paragraph>
              <p className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-5 font-semibold text-slate-900">
                Do not provide your Instagram password, authentication code, recovery code, or session cookie to an unrelated public-content viewer.
              </p>
              <Paragraph>If a site says it only reads publicly available content, it normally doesn&apos;t need your Instagram credentials to perform that task. A separate email sign-in for the viewer&apos;s own account is different. For example, ScanInsta requires its own email-based login for free daily allowances, but doesn&apos;t require your Instagram login.</Paragraph>
              <p className="mt-4">Before using any viewer:</p>
              <ul className="mt-4 list-disc space-y-2 pl-6">
                <li>Check the precise domain in your address bar.</li>
                <li>Understand whether you&apos;re using a free allowance, paid Credits, or a subscription.</li>
                <li>Read relevant cancellation and refund conditions before purchasing.</li>
                <li>Avoid downloads that require unnecessary browser extensions or unusual device permissions.</li>
                <li>Don&apos;t assume a website guarantees complete privacy just because it uses the word &quot;anonymous.&quot;</li>
              </ul>
              <Paragraph>There are also limits no tool can legitimately remove. An anonymous public viewer cannot unlock a private Instagram account, reveal restricted Close Friends stories, or show who visited your Instagram profile.</Paragraph>
              <Paragraph>Instagram does not provide ordinary profile owners with a general list of everyone who viewed their profile. A third-party site claiming to expose that list shouldn&apos;t be treated as providing verified information.</Paragraph>
              <Paragraph>Privacy is more than whether your Instagram username appears in a story viewer list. A service may still process your IP address, browser information, search requests, or payment data. Check its published privacy policy if those details matter to you.</Paragraph>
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
              <p className="mt-4 leading-7 text-indigo-100">If instapv.com isn&apos;t loading and you simply want to look up a public Instagram account, you can start with an independent viewer instead of trying to determine which disputed domain is official.</p>
              <p className="mt-4 leading-7 text-indigo-100">Visit ScanInsta, sign in with your email, and choose the public-content tool that matches your task. You can use your daily free lookup to explore a public profile, examine a public post, check active stories, list public Highlights, or read the first available page of public comments, subject to each tool&apos;s allowance and content availability.</p>
              <p className="mt-4 leading-7 text-indigo-100">For additional lookups, ScanInsta publishes its Credits and plan prices before you purchase. You don&apos;t need to install an app, and you don&apos;t need to connect your personal Instagram account.</p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link href={storyPath} className="rounded-xl bg-white px-5 py-3 text-sm font-semibold text-indigo-700 hover:bg-indigo-50">View public Instagram Stories anonymously</Link>
                <Link href={profilePath} className="rounded-xl border border-white/30 px-5 py-3 text-sm font-semibold text-white hover:bg-white/10">Explore the Instagram Profile Viewer</Link>
                <Link href={pricingPath} className="rounded-xl border border-white/30 px-5 py-3 text-sm font-semibold text-white hover:bg-white/10">Compare free lookups and Credits pricing</Link>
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
