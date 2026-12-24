import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import JsonLd from "@/components/JsonLd";
import TaggedViewerTool from "@/components/TaggedViewerTool";
import { buildPageMetadata } from "@/lib/i18n/page-metadata";
import { site } from "@/lib/site";
import { TAGGED_DESCRIPTION, TAGGED_PATH, TAGGED_TITLE, taggedFaqs, taggedSections } from "@/lib/tagged/content";

const name = "Instagram Tagged Viewer";
const linkClass = "font-semibold text-indigo-700 hover:underline";
const url = `${site.url}${TAGGED_PATH}`;

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  if ((await params).locale !== "en") notFound();
  return buildPageMetadata({ locale: "en", path: TAGGED_PATH, title: TAGGED_TITLE, description: TAGGED_DESCRIPTION });
}

export default async function TaggedViewerPage({ params }: Props) {
  if ((await params).locale !== "en") notFound();
  return (
    <>
      <JsonLd data={[
        {
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          name,
          url,
          description: TAGGED_DESCRIPTION,
          applicationCategory: "UtilitiesApplication",
          operatingSystem: "Any",
          offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        },
        {
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: site.url },
            { "@type": "ListItem", position: 2, name, item: url },
          ],
        },
        {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: taggedFaqs.map(({ question, answer }) => ({
            "@type": "Question", name: question, acceptedAnswer: { "@type": "Answer", text: answer },
          })),
        },
      ]} />
      <section className="border-b border-slate-200 bg-indigo-50/50">
        <div className="container-page py-12 sm:py-16">
          <h1 className="text-center text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl">{name}</h1>
          <p className="mx-auto mb-7 mt-4 max-w-2xl text-center text-slate-600">
            Enter a public Instagram username to view available photos and videos that tag the account, with thumbnails, publishers and post dates where provided.
          </p>
          <TaggedViewerTool />
        </div>
      </section>
      <article className="container-page space-y-10 py-12">
        {taggedSections.map(({ heading, paragraphs }) => (
          <section key={heading} className="mx-auto max-w-3xl">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">{heading}</h2>
            <div className="mt-4 space-y-4 leading-8 text-slate-600">
              {paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            </div>
          </section>
        ))}
        <p className="mx-auto max-w-3xl leading-8 text-slate-600">
          To check a public account itself, use the <Link href="/" className={linkClass}>Profile Viewer</Link>.
          Open a specific publication with the <Link href="/post-viewer" className={linkClass}>Post Viewer</Link> or browse saved Stories with the <Link href="/highlights-viewer" className={linkClass}>Highlights Viewer</Link>.
        </p>
        <section className="mx-auto max-w-3xl" aria-labelledby="tagged-faq-heading">
          <h2 id="tagged-faq-heading" className="text-2xl font-bold tracking-tight text-slate-900">Frequently asked questions</h2>
          <div className="mt-5 space-y-3">
            {taggedFaqs.map(({ question, answer }) => (
              <details key={question} className="rounded-xl border border-slate-200 bg-white px-4 py-3">
                <summary className="cursor-pointer font-semibold text-slate-900">{question}</summary>
                <p className="mt-2 leading-7 text-slate-600">{answer}</p>
              </details>
            ))}
          </div>
        </section>
      </article>
    </>
  );
}
