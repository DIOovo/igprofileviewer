import type { Metadata } from "next";
import { ogImage, site } from "@/lib/site";

const title = "Terms of Service — ScanInsta";
const description =
  "The terms for using ScanInsta, a free-to-start tool for viewing public Instagram profiles.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/terms" },
  openGraph: {
    type: "website",
    url: `${site.url}/terms`,
    title,
    description,
    siteName: site.name,
    images: [ogImage],
  },
  twitter: { card: "summary_large_image", title, description, images: [ogImage.url] },
};

export default function TermsPage() {
  return (
    <section className="container-page py-14">
      <div className="mx-auto max-w-2xl">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          Terms of Service
        </h1>
        <p className="mt-3 text-sm text-slate-500">
          Last updated: October 10, 2026
        </p>

        <div className="mt-6 space-y-5 text-base leading-relaxed text-slate-600">
          <p>
            These Terms of Service (&quot;Terms&quot;) govern your use of{" "}
            {site.name} (&quot;the Service&quot;). By using the Service, you
            agree to these Terms.
          </p>

          <h2 className="text-xl font-semibold text-slate-900">
            1. What the Service does
          </h2>
          <p>
            {site.name} is a tool for viewing publicly available Instagram
            profile information. It provides access to public profile data only
            — including profile photos, bios, follower and post counts, and
            recent public posts.
          </p>

          <h2 className="text-xl font-semibold text-slate-900">
            2. Public data only
          </h2>
          <p>
            {site.name} does not provide access to private Instagram accounts.
            We do not offer, claim, or attempt any means of viewing private
            profiles. You agree not to use the Service to attempt to access
            private or non-public information.
          </p>

          <h2 className="text-xl font-semibold text-slate-900">
            3. Acceptable use
          </h2>
          <p>
            You agree to use the Service lawfully and for legitimate research
            or informational purposes. You may not use the Service to harass,
            defraud, or violate the rights of others, or in any way that
            violates Instagram&apos;s terms of service.
          </p>

          <h2 className="text-xl font-semibold text-slate-900">
            4. No affiliation
          </h2>
          <p>
            {site.name} is an independent tool and is not affiliated with,
            endorsed by, or sponsored by Instagram or Meta. All Instagram
            trademarks and logos are the property of their respective owners.
          </p>

          <h2 className="text-xl font-semibold text-slate-900">
            5. Availability
          </h2>
          <p>
            The Service is provided on an &quot;as is&quot; and &quot;as
            available&quot; basis. We do not guarantee uninterrupted access or
            that public profile data will always be available.
          </p>

          <h2 className="text-xl font-semibold text-slate-900">
            6. Changes
          </h2>
          <p>
            We may update these Terms from time to time. Continued use of the
            Service after changes constitutes acceptance of the updated Terms.
          </p>

          <h2 className="text-xl font-semibold text-slate-900">
            7. Contact
          </h2>
          <p>
            Questions about these Terms? Email us at{" "}
            <a
              href={`mailto:${site.email}`}
              className="font-medium text-slate-900 underline underline-offset-2 hover:text-slate-700"
            >
              {site.email}
            </a>
            .
          </p>
        </div>
      </div>
    </section>
  );
}
