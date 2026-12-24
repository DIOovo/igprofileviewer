export const TAGGED_PATH = "/tagged-viewer";
export const TAGGED_TITLE = "Instagram Tagged Viewer for Public Photos and Videos";
export const TAGGED_DESCRIPTION = "Use the Instagram tagged viewer to check public photos and videos that tag an account. Enter a username and see available posts, authors and dates.";

export const taggedSections = [
  {
    heading: "What tagged photos tell you",
    paragraphs: [
      "A tagged photo is a post in which a publisher has tagged another Instagram account. For example, a photographer can tag a venue in an event photo. The venue is the tagged account, and the photographer is the publisher. Enter the venue's username to look for public posts that tag it. The author shown on each result card identifies the profile that published the actual post.",
      "One event can appear in several unrelated posts. A venue might have its own announcement while visitors share different moments from the same day. The tagged view can surface some of those additional perspectives. A tag is useful context when you are deciding which original publication to open.",
    ],
  },
  {
    heading: "How to use the Instagram tagged viewer",
    paragraphs: [
      "Sign in to ScanInsta, then enter the exact username of the public account you want to check. You can include the @ sign. Complete the verification and select View tagged posts. Each eligible result has a thumbnail, the original publisher's username, and the post date when that date is available. Select the card to open the publication on Instagram.",
      "The free lookup is available once per UTC day for your account and network. A lookup previews up to three public posts from the current batch. If you are checking a business with multiple branches, verify the handle against the branch's website or profile first. Similar display names can belong to very different accounts.",
    ],
  },
  {
    heading: "Read the cards in context",
    paragraphs: [
      "Start with the publisher and the date. If a photo looks like an event you are researching, the original post can give you its caption and surrounding context. The returned date describes when the publication was posted. The tag itself may have been added later, so use the date as a reference for the publication.",
      "A carousel can contain several photos or videos. The card gives you a preview. Open the original to see the sequence and the complete caption. For an older post you already have a direct link to, opening that link is usually the quickest way to confirm what is still available.",
    ],
  },
  {
    heading: "Tagged posts and posts on a profile",
    paragraphs: [
      "A profile's main grid tells you what that account has published. The tagged view shows public publications connected to the account by a tag. Those are two different ways to start a lookup. Use the profile when you want someone's own biography or posts. Use the tagged list when you are looking for a collaborator's photo or a public post that includes the account.",
      "A text mention in a caption or comment is a separate feature. Someone can type an @username without attaching an account tag to the photo or video. If you are looking for a particular mention, check the original caption or conversation as appropriate.",
    ],
  },
  {
    heading: "Tagged posts, Stories and Highlights",
    paragraphs: [
      "Stories are short-lived posts with their own viewing surface. Highlights are collections the account chooses to keep on its profile. A tagged post, on the other hand, is an Instagram publication connected to the account through a tag on the media. This tool focuses on the returned tagged photos and videos. Saved Story collections have a separate viewer.",
      "Imagine a café reposts a visitor's Story in a Highlight. The original post you want could be a photo on that visitor's profile, and it will only appear in a tagged lookup if it is available through the tagged media list. Open the viewer that matches the content you are trying to find.",
    ],
  },
  {
    heading: "Why a tagged post may be missing",
    paragraphs: [
      "Tagged posts can disappear when the publisher removes a post, the tagged account hides it from the profile, or the media is no longer available through public data. You can also get an empty result if an account recently changed its username or if the returned batch has no available posts.",
      "Check the username, then look for the original post link if you have it. If you remember only a person or an event, confirm the publisher separately before making assumptions about what happened to the tag. An empty lookup tells you what was available at the time of the check. It gives you a useful starting point for a follow-up on the original profile.",
    ],
  },
  {
    heading: "A practical example for account research",
    paragraphs: [
      "Suppose you are researching a public gallery account around an exhibition. Start with the gallery's exact username and look for tagged posts from artists, visitors or the organizer. Open the most relevant original publications and compare the authors and dates with the gallery's own announcements. This helps you tell an exhibition photo from a later photo that shows a similar display.",
      "Keep the original post link with any notes you make. The same image may appear in more than one publication, and accounts can change display names. The original link and publisher handle give you a better reference if you need to check the context again later.",
      "For a second example, consider a sports club looking for photos from a match. A sponsor might tag the club in a scoreboard photo, while a fan tags it in a photo from the stands. Check the post date and caption on Instagram to see whether the photo relates to that match.",
    ],
  },
] as const;

export const taggedFaqs = [
  { question: "What does tagged mean on Instagram?", answer: "A tag associates an Instagram account with a photo or video publication. The account that published the post can be different from the account named in the tag." },
  { question: "How do I see public photos that tag an account?", answer: "Enter the account's Instagram username, complete verification, and select View tagged posts. Open a result to see the original publication and its caption on Instagram." },
  { question: "Does this viewer show private accounts?", answer: "The viewer is limited to public Instagram accounts and publicly available publications. Posts with restricted visibility are outside the results." },
  { question: "Are caption mentions included in a tagged lookup?", answer: "The lookup uses the account's tagged media list. A mention typed into a caption or comment can exist without an account tag on the post." },
  { question: "Does the date show when the tag was added?", answer: "When a date is available, the card shows the original publication date. The publisher can add or change an account tag separately." },
  { question: "Do I need an Instagram login?", answer: "The lookup runs through ScanInsta and uses your ScanInsta sign-in for the free daily allowance. Instagram may ask you to sign in when you open an original post on its own website." },
  { question: "Why did I get an empty set of results?", answer: "The returned batch may contain no available tagged posts. Check the exact username. If you have a direct link to a post, check whether it is still available at that address." },
] as const;
