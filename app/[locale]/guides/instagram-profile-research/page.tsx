import type { Metadata } from "next";
import Link from "next/link";
import { ogImage, site } from "@/lib/site";
import { buildPageMetadata } from "@/lib/i18n/page-metadata";

const title = "How to Research a Public Instagram Profile";
const description =
  "A practical method for reviewing a public Instagram profile for creator, brand, or competitor research using only publicly available information.";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return buildPageMetadata({
    locale: locale as any,
    path: "/guides/instagram-profile-research",
    title,
    description,
    openGraph: {
      type: "article",
      images: [ogImage],
    },
    twitter: {
      images: [ogImage.url],
    },
  });
}

export default function ProfileResearchGuide() {
  return (
    <article className="container-page py-14">
      <div className="mx-auto max-w-3xl">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          How to Research a Public Instagram Profile
        </h1>
        <p className="mt-4 text-base leading-relaxed text-slate-600">
          Researching a public Instagram profile is about reading the
          information an account makes publicly available and interpreting it
          carefully. This guide walks through a repeatable process for creator
          research, brand research, and competitor research, using only public
          data — no login, no password, nothing to install. The method below
          works whether you are reviewing one account or a shortlist of them.
        </p>

        <div className="mt-8 space-y-6 text-base leading-relaxed text-slate-600">
          <section>
            <h2 className="text-xl font-semibold text-slate-900">
              Start with the profile bio
            </h2>
            <p className="mt-3">
              The bio is usually the account&apos;s own summary, and it is the
              fastest way to understand intent. Note how the account describes
              itself, the links it shares, and any stated niche or role. Compare
              that description to what the account actually posts — a mismatch
              between a claimed position and the visible content is a useful
              signal to dig into. Confirm the display name and username match
              the person or brand you intended to look up before drawing any
              conclusions. Also note where the bio points — the websites, contact
              handles, or alternate accounts it links to — since these often
              reveal how the owner prefers to be reached and where their primary
              presence lives.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-900">
              Understand follower and following counts
            </h2>
            <p className="mt-3">
              Follower count is a rough indicator of audience size and potential
              reach, and following count hints at how the account connects to
              others. Both are only part of the picture. A large following can
              be earned through years of posting, or it can accumulate for
              reasons unrelated to output quality. Read these numbers as context
              about scale and connectivity, and resist the temptation to treat
              them as proof of credibility, engagement, or commercial value.
              Looking at the two numbers together — including whether an account
              follows far more than it is followed by — can hint at how it uses
              the platform, but keep this as an observation, not a label.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-900">
              Review posting activity
            </h2>
            <p className="mt-3">
              Post count and the rhythm of posting reveal how active an account
              is. An account that publishes consistently may be a more reliable
              long-term partner than one that posts in bursts. Look at whether
              the account is currently active, how often it appears to publish,
              and whether its output is steady. Again, activity says something
              about cadence, not about the quality of any individual post.
              Archived or removed posts can change what you see, so treat the
              displayed count as a reported figure rather than a complete
              publishing history.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-900">
              Look at recent public content
            </h2>
            <p className="mt-3">
              The most informative step is reviewing recent public posts
              directly. Look for the topics and formats the account uses, the
              tone of captions, and how it presents products, services, or ideas.
              Recent content shows what the account is doing now, which matters
              more for research than its oldest posts. Because this content is
              public, you can evaluate it yourself without relying on summary
              numbers alone. If the account shares product reviews, tutorials, or
              promotional posts, note how much of the mix is promotional versus
              other content, because that balance shapes how readers experience
              the profile.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-900">
              Creator research
            </h2>
            <p className="mt-3">
              For creator research, the goal is usually to decide whether a
              creator is a good fit for a collaboration or partnership. Combine
              the bio, follower and following counts, posting activity, and
              recent content to form a view of who the creator is and what their
              audience sees. Follower count helps you screen for scale, but a
              genuine fit also depends on niche alignment, content quality, and
              tone — all of which you can observe in the public posts rather than
              infer from a single number. Finally, check for the basics a brand
              would care about: a completed bio, contact information, a consistent
              visual style, and activity that fits the audience you want to reach.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-900">
              Brand and competitor research
            </h2>
            <p className="mt-3">
              The same public fields support brand and competitor research.
              Track how a brand positions itself in its bio, how often it posts,
              and what themes appear in recent content. Comparing public counts
              and activity across several accounts gives a relative sense of
              where each stands in the market. Just keep the limits in mind:
              public metrics describe visibility and activity, not sales,
              sentiment, or share of voice. Revisiting the same accounts over
              time shows how quickly they grow or shift focus, which is more
              informative than a single snapshot.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-900">
              What public metrics cannot tell you
            </h2>
            <p className="mt-3">
              Public profile data has clear limits. Follower count is not a
              quality score, a reliability score, or a final influence score. A
              public viewer does not tell you what percentage of followers are
              genuinely engaged, whether any follower is a real or automated
              account, or how many people saw a given post. Those signals live
              in private analytics that an account owner can see but the public
              cannot. Treat public counts as a starting point, not a verdict.
              Because of these limits, state plainly what was observed on the
              public page and when it was observed — and avoid presenting a
              follower count as proof of influence or a measure you cannot back
              up.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-900">
              Respect privacy and private accounts
            </h2>
            <p className="mt-3">
              Responsible research stops at what is public. If an account is set
              to private, its internal content is not available, and a research
              process that relies on public data simply cannot include it.
              Making decisions on less information is fine; trying to obtain
              non-public content is not. A clean research process uses only
              what the account owner has chosen to share publicly. A tool that
              reads public fields alone naturally respects that boundary, because
              it never holds credentials or asks the account owner for access.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-900">
              A practical profile research checklist
            </h2>
            <p className="mt-3">
              Use this checklist to keep a public-profile review consistent and
              grounded:
            </p>
            <ul className="mt-3 list-disc space-y-2 pl-5">
              <li>Confirm the username and display name match your target.</li>
              <li>Read the bio for positioning, links, and stated niche.</li>
              <li>Note follower, following, and post counts as context.</li>
              <li>Review recent public posts for topics, tone, and format.</li>
              <li>Check whether posting is current and consistent.</li>
              <li>Record when you captured the data, since counts change.</li>
              <li>Keep conclusions within what the public data supports.</li>
              <li>Stop at private content — do not seek what is not public.</li>
            </ul>
          </section>
        </div>

        <p className="mt-10 border-t border-slate-200 pt-6 text-sm text-slate-500">
          Start with the fundamentals:{" "}
          <Link
            href="/guides/public-instagram-profile-data"
            className="font-semibold text-indigo-600 hover:text-indigo-700"
          >
            What Information Is Public on an Instagram Profile?
          </Link>
        </p>
      </div>
    </article>
  );
}
