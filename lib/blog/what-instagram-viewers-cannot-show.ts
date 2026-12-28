import type { BlogPost } from "@/lib/blog";

const post: BlogPost = {
  slug: "what-instagram-viewers-cannot-show",
  title: "What No Instagram Viewer Can Show You",
  description: "Learn what a public Instagram viewer can show, why posts, comments, and follower names may be missing, and how to check what each result tells you.",
  published: "2026-12-28",
  intro: "A public Instagram viewer can show only the data available to it. Private posts and messages require authorized access. If something public seems missing, check the exact link, the type of lookup, and the result message.",
  sections: [
    {
      heading: "Check what the viewer actually looked up",
      paragraphs: [
        [
          "A profile and a post are two different things to look up. Enter a username in the ",
          { href: "/", label: "Instagram Profile Viewer" },
          " to check the current public profile and any recent posts it returns. Start with the post link when you need one particular image, Reel, or caption. A recent-post preview can leave out an older post that still opens from its original link.",
        ],
        [
          "Suppose a café’s website links to an Instagram video about a menu change. The café’s profile preview shows newer posts. Open the original video link in the ",
          { href: "/post-viewer", label: "Post Viewer" },
          " and check the handle and caption together. If the link itself leads to an unavailable page, record that result separately. The difference helps you tell a missing item in a preview from an unavailable publication.",
        ],
      ],
    },
    {
      heading: "Keep audience limits separate from lookup errors",
      paragraphs: [
        "Private posts, Close Friends Stories, and direct messages have a restricted audience. Access runs through Instagram and depends on the permissions for that content. A link shared in a group chat may identify an item while leaving its audience unchanged. If you need to see a specific item, ask the person who shared it for a copy they have permission to share.",
        "If a public Instagram viewer returns an empty result for what you expected to be public, note the message. A notice about reaching a limit describes your access to the lookup. A message about unavailable content describes what the service could return at that moment. If the cause is unclear, open the original address and check the handle or link. A screenshot from last week can help identify the item while leaving its current availability open.",
      ],
    },
    {
      heading: "Treat totals and lists as separate results",
      paragraphs: [
        [
          "A profile’s follower count describes the size of its audience. If you need the value for a note or comparison, open the ",
          { href: "/", label: "public profile summary" },
          " and record the number as displayed, along with the date. A displayed count contains no individual follower names. ScanInsta’s profile summary provides aggregate counts and recent public content.",
        ],
        [
          "If the actual follower names are the deliverable, ",
          { href: "https://igfollowerexporter.com/", label: "IG Follower Exporter" },
          " can export available follower records from a public profile to CSV. Its coverage depends on what it can retrieve and the export limit. Keep the displayed follower count and exported row count in separate fields. A smaller CSV on its own provides no evidence that the account lost followers.",
        ],
        [
          "The same distinction applies to comments. A post can display a comment total while the ",
          { href: "/comment-viewer", label: "Comment Viewer" },
          " returns only an available page of the discussion. When a particular comment matters, copy the post link and record the comment only if you can see it. Describe the pages you examined before drawing conclusions about the whole conversation.",
        ],
      ],
    },
    {
      heading: "Check whether an older Story was shared elsewhere",
      paragraphs: [
        [
          "When a Story is no longer available in the live feed, look for a version the owner chose to keep public. The ",
          { href: "/highlights-viewer", label: "Highlights Viewer" },
          " lets you look for saved public Highlights. The same account might also have posted the announcement as a Reel or a regular post. For example, a venue can share opening hours in a Story and later pin the same information in a Highlight.",
        ],
        "Treat a matching public item as a separate source. Save its link when one is available, or keep the handle and Highlight title. Check the text or date before assuming the items match. If there is no public copy, ask the account owner where they publish the information you need. A fresh lookup can check current availability, while an expired Story has no guaranteed public copy.",
      ],
    },
    {
      heading: "Decide whether another lookup would help",
      paragraphs: [
        [
          "For supported tools, the standard free allowance is one lookup per tool per UTC day after you sign in to ScanInsta, subject to availability. The viewer can perform a public lookup without an Instagram login. Check ",
          { href: "/pricing", label: "ScanInsta pricing" },
          " for what each free lookup covers and what a further lookup costs.",
        ],
        "Retry when you have a better input, such as the exact post link from the person who sent it. If your main question is whether a post still exists, share the exact URL with the person who can confirm it. When a lookup succeeds but leaves the field you wanted blank, save the result before spending another lookup. Rechecking the same input may return the same limited view.",
        [
          "A useful note includes the account handle, the date you checked, and the specific thing you observed. Write “the menu video was missing from the recent-post preview.” That wording stays within what you could verify. The ",
          { href: "/guides", label: "Instagram Profile Guides" },
          " cover how to check public profile fields against other sources.",
        ],
      ],
    },
  ],
};

export default post;
