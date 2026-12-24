import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import JsonLd from "@/components/JsonLd";
import { buildPageMetadata } from "@/lib/i18n/page-metadata";
import { PLAN_LIMITS } from "@/lib/entitlements/plans";
import { CREDIT_PACKS, PLANS } from "@/lib/pricing";
import { site } from "@/lib/site";
import { comparisonIndexPath, comparisonReviewDate, viewerComparisons, viewerTools } from "@/lib/viewer-comparisons";

const textLink = "font-semibold text-indigo-700 underline underline-offset-2";
const sectionHeading = "text-2xl font-bold tracking-tight text-slate-900";
const dateLabel = new Intl.DateTimeFormat("en", { dateStyle: "long", timeZone: "UTC" })
  .format(new Date(comparisonReviewDate));
const plus = PLANS.find(({ id }) => id === "plus")!;
const pack = CREDIT_PACKS[0];

type Props = { params: Promise<{ locale: string; competitor: string }> };

async function getComparison(params: Props["params"]) {
  const { locale, competitor } = await params;
  if (locale !== "en") notFound();
  const entry = viewerComparisons.find(({ slug }) => slug === competitor);
  if (!entry) notFound();
  return entry;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const item = await getComparison(params);
  return buildPageMetadata({
    locale: "en", path: `/vs/${item.slug}`, title: item.title, description: item.description,
    openGraph: { type: "article" },
  });
}

export default async function ComparisonPage({ params }: Props) {
  const item = await getComparison(params);
  const headline = `ScanInsta vs ${item.name}`;
  const url = `${site.url}/vs/${item.slug}`;

  return (
    <article className="container-page py-12 sm:py-16">
      <JsonLd data={[
        {
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: site.url },
            { "@type": "ListItem", position: 2, name: "Compare Instagram viewers", item: site.url + comparisonIndexPath },
            { "@type": "ListItem", position: 3, name: headline, item: url },
          ],
        },
        {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: item.faqs.map(({ question, answer }) => ({
            "@type": "Question", name: question, acceptedAnswer: { "@type": "Answer", text: answer },
          })),
        },
      ]} />
      <div className="mx-auto max-w-4xl space-y-10">
        <header>
          <Link href={comparisonIndexPath} className={textLink}>Compare Instagram viewers</Link>
          <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">{headline}</h1>
          <p className="mt-4 leading-7 text-slate-600">{item.intro}</p>
          <p className="mt-3 text-sm text-slate-600">Reviewed <time dateTime={comparisonReviewDate}>{dateLabel}</time></p>
        </header>
        <section>
          <h2 className={sectionHeading}>What each viewer shows</h2>
          <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[36rem] text-left text-sm leading-6">
              <caption className="sr-only">{headline} for public Instagram content</caption>
              <thead className="bg-slate-50 text-slate-900">
                <tr>
                  <th scope="col" className="p-3">Content</th>
                  <th scope="col" className="p-3">ScanInsta</th>
                  <th scope="col" className="p-3">{item.name}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {item.rows.map(({ tool, competitor }) => (
                  <tr key={tool} className="align-top">
                    <th scope="row" className="p-3 font-semibold text-slate-900">{viewerTools[tool].label}</th>
                    <td className="p-3 text-slate-600">{viewerTools[tool].description}</td>
                    <td className="p-3 text-slate-600">{competitor}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <section className="space-y-3 leading-7 text-slate-600">
          <h2 className={sectionHeading}>Which viewer fits your lookup?</h2>
          <h3 className="font-semibold text-slate-900">When to use ScanInsta</h3>
          <p>{item.scaninstaFit}</p>
          <h3 className="font-semibold text-slate-900">When to use {item.name}</h3>
          <p>{item.competitorFit}</p>
        </section>
        <section className="space-y-3 leading-7 text-slate-600">
          <h2 className={sectionHeading}>Free access and pricing</h2>
          <p>
            ScanInsta offers a daily free lookup after sign-in for the tools in this comparison, subject to availability.
            For Highlights, the free lookup covers the list. Tagged Viewer previews up to three results and has its own free daily limit.
            For supported paid lookups, Plus is ${plus.monthlyPrice}/month for {PLAN_LIMITS.plus.monthlyCredits.toLocaleString("en-US")} monthly Credits.
            A one-time {pack.name} costs ${pack.price} for {pack.credits.toLocaleString("en-US")} Credits. Prices shown in USD. <Link href="/pricing" className={textLink}>See ScanInsta pricing</Link>.
          </p>
          <p>{item.pricing} <a href={item.pricingHref} className={textLink}>See {item.name}’s published pricing</a>.</p>
        </section>
        <section>
          <h2 className={sectionHeading}>Frequently asked questions</h2>
          <div className="mt-4 space-y-3">
            {item.faqs.map(({ question, answer }) => (
              <details key={question} className="rounded-xl border border-slate-200 bg-white px-4 py-3">
                <summary className="cursor-pointer font-semibold text-slate-900">{question}</summary>
                <p className="mt-2 leading-7 text-slate-600">{answer}</p>
              </details>
            ))}
          </div>
        </section>
        <section className="rounded-xl border border-slate-200 bg-slate-50 p-5">
          <h2 className="text-xl font-semibold text-slate-900">Open a ScanInsta viewer</h2>
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
            {Object.values(viewerTools).map(({ href, linkLabel }) => (
              <Link key={href} href={href} className={textLink}>{linkLabel}</Link>
            ))}
          </div>
        </section>
        <section>
          <h2 className="text-lg font-semibold text-slate-900">Public product pages reviewed</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {item.sources.map(({ label, href }) => (
              <li key={href}><a href={href} className={textLink}>{label}</a></li>
            ))}
          </ul>
        </section>
      </div>
    </article>
  );
}
