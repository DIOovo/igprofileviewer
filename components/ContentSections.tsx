import Link from "next/link";

export default function ContentSections() {
  return (
    <section className="container-page py-14">
      <div className="mx-auto max-w-3xl space-y-12">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            What you can see on a public Instagram profile
          </h2>
          <p className="mt-4 text-base leading-relaxed text-slate-600">
            ScanInsta reads only the information Instagram makes publicly
            available. For any public account you can see the username, the
            display name, the bio the owner wrote, and the profile photo. The
            view also includes the follower count, following count, and post
            count, along with the account&apos;s verification status. Where the
            public page allows it, the tool shows a short list of recent public
            posts so you can review what the account has shared. All of this is
            public Instagram profile information — the same details anyone can
            see by visiting the profile page — and none of it depends on a login,
            a password, or installing an app.
          </p>
        </div>

        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            How to read follower, following and post counts
          </h2>
          <p className="mt-4 text-base leading-relaxed text-slate-600">
            These three numbers are best read as background signals, not final
            verdicts. Follower count is a rough reference for audience size and
            potential reach, which makes it a useful starting point for
            influencer screening and brand research. Following count suggests
            how the account engages with others, hinting at a social network or
            engagement pattern worth noting. Post count reflects how actively
            the account publishes content. Together these figures support
            creator research and competitor research by giving you a quick public
            snapshot. ScanInsta does not turn them into a quality score, a
            reliability score, or any final statement about an account&apos;s
            influence — they are simply public numbers you can interpret in
            context.
          </p>
        </div>

        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Public vs private accounts on Instagram
          </h2>
          <p className="mt-4 text-base leading-relaxed text-slate-600">
            ScanInsta can only display data that is publicly available. If an
            account is set to public, its profile information and recent public
            posts are visible to the tool. If an account is set to private, its
            internal content is not publicly available — so it cannot be shown
            through ScanInsta. This is not a technical limit to work around; it
            simply reflects that private account data is not public information.
            ScanInsta never bypasses privacy settings and cannot be used to view
            private posts, private followers, or any other non-public content.
            It is a viewer for public profiles only.
          </p>
        </div>

        <div className="pt-2 text-center">
          <Link
            href="/guides"
            className="inline-flex items-center gap-1 text-sm font-semibold text-indigo-600 transition-colors hover:text-indigo-700"
          >
            Explore Instagram Profile Guides →
          </Link>
        </div>
      </div>
    </section>
  );
}