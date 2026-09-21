import type { Metadata } from "next";
import { ogImage, site } from "@/lib/site";

const title = "About — ScanInsta";
const description =
  "ScanInsta is a free browser tool for viewing publicly available Instagram profile information.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/about" },
  openGraph: {
    type: "website",
    url: `${site.url}/about`,
    title,
    description,
    siteName: site.name,
    images: [ogImage],
  },
  twitter: { card: "summary_large_image", title, description, images: [ogImage.url] },
};

export default function AboutPage() {
  return (
    <section className="container-page py-14">
      <div className="mx-auto max-w-2xl">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          About {site.name}
        </h1>
        <div className="mt-6 space-y-5 text-base leading-relaxed text-slate-600">
          <p>
            {site.name} is a tool for viewing publicly available Instagram
            profile information. Enter a username and you can see a public
            account&apos;s profile photo, bio, follower count, following count,
            post count, and recent public posts — all from your browser.
          </p>

          <h2 className="text-xl font-semibold text-slate-900">
            Public data, used responsibly
          </h2>
          <p>
            {site.name} is designed around public information. We never require
            a login or password, and we do not attempt to access private
            accounts. If a profile is set to private, it is not available
            through this tool.
          </p>

          <h2 className="text-xl font-semibold text-slate-900">
            Built for research
          </h2>
          <p>
            {site.name} is built for everyday research tasks — influencer
            vetting, competitor research, brand partnership screening, and media
            research. It gives teams and individuals a quick, reliable way to
            review public profiles without installing an app.
          </p>

          <h2 className="text-xl font-semibold text-slate-900">
            Independent
          </h2>
          <p>
            {site.name} is an independent project. It is not affiliated with,
            endorsed by, or sponsored by Instagram or Meta.
          </p>
        </div>
      </div>
    </section>
  );
}
