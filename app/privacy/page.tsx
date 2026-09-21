import type { Metadata } from "next";
import { ogImage, site } from "@/lib/site";

const title = "Privacy Policy — ScanInsta";
const description =
  "How ScanInsta handles data when you use the tool to view public Instagram profiles.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/privacy" },
  openGraph: {
    type: "website",
    url: `${site.url}/privacy`,
    title,
    description,
    siteName: site.name,
    images: [ogImage],
  },
  twitter: { card: "summary_large_image", title, description, images: [ogImage.url] },
};

export default function PrivacyPage() {
  return (
    <section className="container-page py-14">
      <div className="mx-auto max-w-2xl">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          Privacy Policy
        </h1>
        <p className="mt-3 text-sm text-slate-500">
          Last updated: September 20, 2026
        </p>

        <div className="mt-6 space-y-5 text-base leading-relaxed text-slate-600">
          <p>
            This Privacy Policy explains what information {site.name}{" "}
            (&quot;we&quot;, &quot;us&quot;) processes when you use our
            website.
          </p>

          <h2 className="text-xl font-semibold text-slate-900">
            What we look up
          </h2>
          <p>
            {site.name} only reads publicly available Instagram profile
            information. When you enter a username, we fetch the public data for
            that profile — such as profile photo, bio, follower and post counts,
            and recent public posts. The username is sent to our data provider
            and may be cached for the rest of the UTC calendar day to reduce
            repeated requests.
          </p>

          <h2 className="text-xl font-semibold text-slate-900">
            Information we do not collect
          </h2>
          <p>
            We do not require an Instagram login and we never ask for any
            user&apos;s password. We do not collect private account data, and we
            do not attempt to access private Instagram profiles.
          </p>

          <h2 className="text-xl font-semibold text-slate-900">
            Automatically collected data
          </h2>
          <p>
            Like most websites, our hosting infrastructure may log standard
            technical information such as browser type, device type, and
            approximate request data to keep the service running and secure.
            This does not include Instagram passwords or private account
            content.
          </p>

          <h2 className="text-xl font-semibold text-slate-900">
            Third-party services
          </h2>
          <p>
            We may use third-party analytics or advertising services to
            understand usage and support the free service. Where such services
            are used, they process data under their own privacy policies.
          </p>

          <h2 className="text-xl font-semibold text-slate-900">
            Contact
          </h2>
          <p>
            If you have questions about this policy, contact us through the
            website.
          </p>
        </div>
      </div>
    </section>
  );
}
