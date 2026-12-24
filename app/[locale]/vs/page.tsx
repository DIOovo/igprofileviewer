import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { buildPageMetadata } from "@/lib/i18n/page-metadata";
import { comparisonIndexPath, viewerComparisons } from "@/lib/viewer-comparisons";

const title = "Compare Public Instagram Viewers | ScanInsta";
const description = "Compare tools for viewing public Instagram posts, saved Highlights and tagged photos. See the inputs, public features and pricing of each viewer.";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  if ((await params).locale !== "en") notFound();
  return buildPageMetadata({ locale: "en", path: comparisonIndexPath, title, description });
}

export default async function ComparisonIndex({ params }: Props) {
  if ((await params).locale !== "en") notFound();

  return (
    <section className="container-page py-12 sm:py-16">
      <div className="mx-auto max-w-3xl">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Compare public Instagram viewers</h1>
        <p className="mt-4 leading-7 text-slate-600">
          Find the right viewer for the public Instagram content you want to check.
          Each comparison covers supported inputs, visible results and paid options.
        </p>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2">
          {viewerComparisons.map((comparison) => (
            <li key={comparison.slug} className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-lg font-semibold text-slate-900">
                <Link href={`/vs/${comparison.slug}`} className="hover:text-indigo-700 hover:underline">
                  ScanInsta vs {comparison.name}
                </Link>
              </h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">{comparison.description}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
