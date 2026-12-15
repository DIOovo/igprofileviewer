import type { BlogPost } from "@/lib/blog";

const post: BlogPost = {
  slug: "why-private-instagram-accounts-show-nothing",
  title: "Why a Private Instagram Account Shows Nothing in a Viewer",
  description: "Learn why a private Instagram account returns no posts in a public viewer, how to tell privacy from a lookup error, and what to do with the link you have.",
  published: "2026-12-15",
  intro: "A private Instagram account can show nothing in a viewer because its posts are limited to approved followers. ScanInsta reads public profiles. If it identifies the account as private, it returns a privacy message instead of the posts.",
  sections: [
    {
      heading: "Why a visible profile can still have hidden posts",
      paragraphs: [
        [
          "You might recognize the username, bio, or photo on Instagram and still be unable to see an account’s posts. Those details help identify the account. The owner controls who can see what they share. When an account is private, the owner decides which followers to approve. For an explanation of that setting, see ",
          { href: "https://familycenter.meta.com/static-resource/a-parent-and-guardians-guide-to-instagram/#page=21", label: "Meta’s guide to Instagram account privacy" },
          ".",
        ],
        "For example, you may have the correct profile link for a photographer and recognize the name or image on the account. That can help you make sure you have the right person before asking for a portfolio. Viewing the photographs they shared on Instagram is a separate step, subject to the audience the photographer chose for that account.",
        [
          "When the ",
          { href: "/", label: "ScanInsta Profile Viewer" },
          " identifies a private profile, it stops at the privacy message. You might see basic details on Instagram itself and get that message in ScanInsta for the same handle. Use the message to decide whether a public lookup can answer your question.",
        ],
      ],
    },
    {
      heading: "Read the message before trying again",
      paragraphs: [
        "If ScanInsta reports a private Instagram account, there is little value in entering the same handle again. The account owner would need to make the posts public for those posts to become eligible for a public lookup. You can ask the owner for the specific item you need, or request to follow the account through Instagram and let them decide.",
        "“Profile not found” gives you a different lead. The link may be old, the username may have changed, or the account may no longer be available. Check the address against a source the account owner controls, such as their website or a newer message from them. If you only have an old screenshot, ask for the current link before trying similar handles.",
        "A temporary error gives even less information about the account itself. If a request times out, try again later with the same verified username. If the viewer loads a bio and counts but no recent posts, report what you actually saw. Write “recent posts were unavailable in this lookup” if that is what the result shows. An empty grid can describe how the lookup went, while the private label describes the audience setting the viewer detected.",
      ],
    },
    {
      heading: "Why you can see a post in your own Instagram account",
      paragraphs: [
        "Say a friend shares a Reel link. It opens in your Instagram app because the owner has approved your account as a follower. Another person can open the same link and find the Reel unavailable. Their account has a different level of access. The link points to the same Reel in both cases.",
        "A ScanInsta sign-in manages access to ScanInsta, including its free allowance where available. Your Instagram account is separate. A ScanInsta lookup can use what is publicly available at the time of the request. The access your Instagram account has as an approved follower stays with that account.",
        "You may find a public version of the same announcement on a partner’s profile. Treat that as its own source. For example, an event venue may share the date and location from a private organizer’s Reel without publishing the Reel itself. You can use the venue’s public post to confirm those details. If you need the organizer’s exact wording or media, ask them for a shareable copy. Opening a public post from a different account gives you evidence about that post alone.",
        "If a public post you saw last week disappears, record the date you last saw it. The owner may have taken the post down, changed the account’s audience, or moved the content elsewhere. A single missing link rarely tells you which change happened. If a team depends on the item, ask its owner for a current public link or a version they can share directly.",
      ],
    },
    {
      heading: "Find a public source that answers your question",
      paragraphs: [
        "Start with the information you need. If you are checking when a studio opens, its website or a public event listing may be enough. If you need a photographer’s portfolio, ask for a public gallery link. If you need a particular announcement, ask the person who sent you the private link for a public version of the announcement.",
        [
          "When the owner points you to a public account, you can ",
          { href: "/", label: "look up that public Instagram profile" },
          " and compare the available details with the source that gave you the link. For example, use an official website to confirm which handle belongs to a business. Then check what the public profile can tell you about the specific post or announcement.",
        ],
        [
          "If you are recording the result for someone else, include the profile link, the date and what you were able to see. A note such as “ScanInsta reported the profile as private on the day I checked” documents the outcome without drawing conclusions about what the owner shares. For more ways to check and record public profile information, see the ",
          { href: "/guides", label: "Instagram Profile Guides" },
          ".",
        ],
      ],
    },
  ],
};

export default post;
