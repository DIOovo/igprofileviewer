import type { Metadata } from "next";
import Link from "next/link";
import { ogImage, site } from "@/lib/site";
import { buildPageMetadata } from "@/lib/i18n/page-metadata";

const title = "What Information Is Public on an Instagram Profile?";
const description =
  "A complete, plain-English guide to the public fields on an Instagram profile — username, bio, photo, counts, verification status, and recent posts.";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return buildPageMetadata({
    locale: locale as any,
    path: "/guides/public-instagram-profile-data",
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

export default function PublicProfileDataGuide() {
  return (
    <article className="container-page py-14">
      <div className="mx-auto max-w-3xl">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          What Information Is Public on an Instagram Profile?
        </h1>
        <p className="mt-4 text-base leading-relaxed text-slate-600">
          When you visit a public Instagram account, you are looking at
          information the account owner has chosen to make visible to anyone.
          This guide explains exactly which fields are public, what each one
          means, and what changes if an account is set to private. It is written
          for people who want to understand public profile data clearly and use
          it responsibly.
        </p>

        <div className="mt-8 space-y-6 text-base leading-relaxed text-slate-600">
          <section>
            <h2 className="text-xl font-semibold text-slate-900">
              What counts as public Instagram profile information
            </h2>
            <p className="mt-3">
              Public Instagram profile information is the set of fields that
              Instagram displays for a profile set to public, without requiring
              the viewer to log in or be approved. Put simply, if anyone can see
              it by opening the profile page, it is public. This set is
              consistent and well defined, which is what makes it useful: the
              same fields — username, name, bio, photo, counts, verification
              status, and recent posts — are available across accounts. A
              profile viewer like {site.name} reads these public fields and
              presents them in one place. Because this public set is consistent,
              it can be gathered and summarized without any special access.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-900">
              Username, name, bio and profile photo
            </h2>
            <p className="mt-3">
              The most basic public identity fields are the username, display
              name, bio, and profile photo. The username is the unique handle
              used to find the account. The display name is the name shown at
              the top of the profile. The bio is the short text the owner wrote
              to describe the account — often a summary, a role, links, or
              contact details — and the profile photo is the image they selected
              to represent the account. These four fields tell you who the
              account presents itself as and are often the fastest way to confirm
              you are looking at the right profile. Because a username can be
              changed while the account&apos;s history and followers remain, the
              handle you see today may differ from one used earlier.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-900">
              Follower, following and post counts
            </h2>
            <p className="mt-3">
              Every public profile shows three numbers. The follower count is how
              many accounts follow this one, which is a rough signal of audience
              size and potential reach. The following count is how many accounts
              this profile follows, which hints at how it connects to others.
              The post count is the number of posts the account has published
              publicly. These numbers are best read as background context rather
              than as a measurement of quality or influence — they describe
              scale and activity, not trustworthiness or engagement depth. A
              viewer reflects the counts as the platform displays them on the
              public profile.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-900">
              Verification status
            </h2>
            <p className="mt-3">
              A verified badge indicates that Instagram has confirmed the account
              represents the person, brand, or organization it claims to be. The
              badge is a checkmark shown next to the name, and it is a way to
              tell a notable public figure or official brand apart from lookalike
              accounts. Verification says something about identity and reach, but
              it is not a statement about the quality of the account&apos;s
              content, and it does not automatically make an account more
              trustworthy to work with. Verification also says nothing about how
              active, popular, or worth following an account is — it confirms
              identity and nothing more.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-900">
              Recent public posts
            </h2>
            <p className="mt-3">
              A public profile also exposes its recent public posts. On the
              profile page you can scroll through posts currently visible to the
              public. A profile viewer typically summarizes this by showing a
              selection of the most recent public posts so you can get a quick
              sense of the account&apos;s content without browsing the full grid.
              These are the account&apos;s own public posts — the same posts any
              visitor can see. What a viewer cannot do is reach beyond that
              public set: comments, likes, and direct messages are not part of
              the public profile and are not shown.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-900">
              What changes when an account is private
            </h2>
            <p className="mt-3">
              When an account switches to private, the situation changes
              significantly. A private account&apos;s posts and much of its
              profile detail are no longer visible to the general public. Public
              data viewers cannot display that content, because the content is no
              longer public. This is not a restriction that a tool can bypass; it
              is simply what the account owner has chosen by using Instagram&apos;s
              privacy setting. {site.name} does not attempt to access private
              accounts, private posts, or private follower lists.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-900">
              Why public data can change over time
            </h2>
            <p className="mt-3">
              Public profile data is dynamic. Follower and following counts move
              as people follow and unfollow. Post counts grow as an account
              publishes, or shrink if posts are archived or deleted. Bios are
              rewritten, profile photos are swapped, and usernames can be
              changed. Because version of the data matters, a lookup is a
              snapshot of what is public at that moment. If you are using the
              numbers for research, read them as a point-in-time reference rather
              than a fixed record. Even the verified badge can be added or removed,
              so treat every field as subject to change.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-900">
              How to use public profile information responsibly
            </h2>
            <p className="mt-3">
              Public does not mean context-free. The most responsible way to use
              this data is to present it accurately and in view of the account
              owner&apos;s intent, to avoid implying conclusions the numbers do
              not support, and to respect privacy settings. A quick checklist:
              confirm you have the right profile, note when you captured the
              data, keep follower and post counts as context rather than verdict,
              and stop at the boundary of what is public. A profile viewer can
              gather the fields, but the interpretation is still yours.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-900">
              Common questions
            </h2>
            <div className="mt-3 space-y-4">
              <div>
                <p className="font-semibold text-slate-900">
                  Is a bio always public?
                </p>
                <p className="mt-1">
                  For a public account, the bio is public. A private account may
                  still show basic profile information, including its bio, even
                  though its private posts are not publicly available.
                </p>
              </div>
              <div>
                <p className="font-semibold text-slate-900">
                  Do post counts include only public posts?
                </p>
                <p className="mt-1">
                  Post counts reflect what is visible on the account. If a post
                  is archived or removed from the public view, the count changes
                  accordingly.
                </p>
              </div>
              <div>
                <p className="font-semibold text-slate-900">
                  Can I see a private profile through a public viewer?
                </p>
                <p className="mt-1">
                  No. When content is behind a private setting it is not public,
                  so public viewers cannot and do not display it.
                </p>
              </div>
            </div>
          </section>
        </div>

        <p className="mt-10 border-t border-slate-200 pt-6 text-sm text-slate-500">
          Next, learn how to use this information in practice:{" "}
          <Link
            href="/guides/instagram-profile-research"
            className="font-semibold text-indigo-600 hover:text-indigo-700"
          >
            How to Research a Public Instagram Profile
          </Link>
          .
        </p>
      </div>
    </article>
  );
}
