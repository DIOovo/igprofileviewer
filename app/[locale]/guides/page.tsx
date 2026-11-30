import type { Metadata } from "next";
import Link from "next/link";
import { getLocale } from "next-intl/server";
import { ogImage, site } from "@/lib/site";
import { buildPageMetadata } from "@/lib/i18n/page-metadata";

const title = "Instagram Profile Guides — ScanInsta";
const description =
  "Guides on understanding public Instagram profile data and using it responsibly for profile and creator research.";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return buildPageMetadata({
    locale: locale as any,
    path: "/guides",
    title,
    description,
    openGraph: {
      type: "website",
      images: [ogImage],
    },
    twitter: {
      images: [ogImage.url],
    },
  });
}

const GUIDES = [
  {
    href: "/guides/public-instagram-profile-data",
    title: "What Information Is Public on an Instagram Profile?",
    description:
      "A clear breakdown of the public fields on a profile — username, bio, photo, counts, verification status, and recent posts — and what changes when an account is private.",
  },
  {
    href: "/guides/instagram-profile-research",
    title: "How to Research a Public Instagram Profile",
    description:
      "A practical method for reviewing a public profile for creator, brand, or competitor research — including what public metrics can and cannot tell you.",
  },
];

export default async function GuidesPage() {
  const locale = await getLocale();

  return (
    <section className="container-page py-14">
      <div className="mx-auto max-w-3xl">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          Instagram Profile Guides
        </h1>
        <p className="mt-4 text-base leading-relaxed text-slate-600">
          These guides cover the fundamentals of public Instagram profile data,
          how to review it for profile research, and how to do so in a
          privacy-aware way. Each guide focuses on what is publicly available
          and how to read it responsibly — no login, no password, nothing to
          install.
          {locale === "en" ? (
            <>{" "}To browse a public account’s followers, use the <Link href="/follower-tracker" className="font-semibold text-indigo-600 hover:text-indigo-700">Instagram follower viewer</Link>.</>
          ) : null}
        </p>

        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {GUIDES.map((guide) => (
            <Link
              key={guide.href}
              href={guide.href}
              className="group rounded-xl border border-slate-200 bg-white p-6 shadow-sm transition-colors hover:border-indigo-200 hover:bg-indigo-50/40"
            >
              <h2 className="text-lg font-semibold text-slate-900 group-hover:text-indigo-700">
                {guide.title}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                {guide.description}
              </p>
              <span className="mt-4 inline-block text-sm font-semibold text-indigo-600">
                Read the guide →
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
