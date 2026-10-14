import type { Metadata } from "next";
import { ogImage, site } from "@/lib/site";
import { isFreeTierEnabled } from "@/lib/feature-flags";
import { buildPageMetadata } from "@/lib/i18n/page-metadata";

const title = "About — ScanInsta";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const freeTierEnabled = await isFreeTierEnabled();
  const description = freeTierEnabled
    ? "ScanInsta is a free-to-start browser tool for viewing publicly available Instagram profile information."
    : "ScanInsta is a browser tool for viewing publicly available Instagram profile information.";

  return buildPageMetadata({
    locale: locale as any,
    path: "/about",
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

export default function AboutPage() {
  return (
    <section className="container-page py-14">
      <div className="mx-auto max-w-2xl">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          About {site.name}
        </h1>

        <div className="mt-6 space-y-5 text-base leading-relaxed text-slate-600">
          <p>
            {site.name} is a browser tool for viewing publicly available
            Instagram profile information. It gathers the details anyone can
            already see on a public profile into one simple, readable view — no
            login, no password, nothing to install. Because the information is
            public, the tool works the same way opening a profile page does: it
            shows what is already visible, just organized clearly in one place.
          </p>

          <h2 className="text-xl font-semibold text-slate-900">
            What {site.name} does
          </h2>
          <p>
            You enter a username, and {site.name} shows the public information
            attached to that account: the profile photo, display name, bio,
            follower count, following count, post count, and verification
            status, along with a short list of recent public posts when the
            public page makes them available. The whole experience runs in your
            browser, so there is no app to download and no account to create.
            The goal is speed and simplicity: one lookup returns the key public
            fields, without asking you to log in or granting any special access.
          </p>

          <h2 className="text-xl font-semibold text-slate-900">
            What public Instagram profile data means
          </h2>
          <p>
            &quot;Public&quot; here has a specific meaning: it is the information
            Instagram displays on a profile that is set to public. An account
            owner can change whether their profile is public or private at any
            time, and {site.name} simply reflects what is publicly visible.
            Because that data is public, no password, login, or special
            permission is required to review it. {site.name} does not interpret
            or change that data — it only presents it. This distinction between
            public and private is the foundation of how the tool works and of
            what it can responsibly show.
          </p>

          <h2 className="text-xl font-semibold text-slate-900">
            Who {site.name} is for
          </h2>
          <p>
            {site.name} is built for everyday research that relies on public
            information. Solo users use it for a quick profile lookup. Creators
            and teams use it for creator research — reviewing a potential
            collaborator before reaching out. Marketers and analysts use it for
            brand research and competitor research, comparing publicly visible
            counts and recent activity across accounts. In every case, the value
            is speed and clarity: the public details are gathered into one place
            instead of spread across a profile page. Whether you are vetting a
            collaborator, checking a brand&apos;s recent output, or simply
            satisfying a quick curiosity, the same straightforward lookup
            applies.
          </p>

          <h2 className="text-xl font-semibold text-slate-900">
            What {site.name} does not do
          </h2>
          <p>
            {site.name} shows public profiles only. It cannot view a private
            account, and it does not attempt to access private content, private
            followers, or any information behind privacy settings. It does not
            ask for or store passwords, and it is not affiliated with, endorsed
            by, or sponsored by Instagram or Meta. The tool also does not assign
            quality scores, reliability ratings, or influence rankings — it
            simply reports the public numbers as they appear.
          </p>

          <h2 className="text-xl font-semibold text-slate-900">
            Data freshness and availability
          </h2>
          <p>
            Public profile information changes over time: an account gains
            followers, edits a bio, or removes a post. The data {site.name}{" "}
            returns reflects the most recent public information available at the
            time of the lookup, and it may be briefly cached to keep repeated
            lookups fast. If an account is private, deleted, or temporarily
            unavailable, the tool reports that instead of inventing a result.
            Because availability depends on what Instagram makes public, some
            fields or recent posts may be missing at any given moment. If you
            need a number for a report or a decision, note the date you captured
            it, because the same profile can show a different count tomorrow.
          </p>

          <h2 className="text-xl font-semibold text-slate-900">
            Privacy and responsible use
          </h2>
          <p>
            {site.name} is designed around public information and responsible
            use. It never requires a login or password and does not access
            private accounts. If you are using the tool for research, treat
            public data the way you would treat any public content: accurately
            and in context, without implying facts the numbers do not support.
            For more detail, see our Privacy Policy and Terms of Service.
          </p>

          <h2 className="text-xl font-semibold text-slate-900">
            Feedback and contact
          </h2>
          <p>
            Questions, feedback, and data concerns are welcome through the
            contact page. Please do not send Instagram passwords or other
            sensitive account information when reaching out — it is never needed
            to use {site.name}.
          </p>
        </div>
      </div>
    </section>
  );
}
