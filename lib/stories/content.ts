export const STORY_VIEWER_TITLE = "Watch Instagram Stories Anonymously — Anonymous Story Viewer";
export const STORY_VIEWER_DESCRIPTION =
  "Watch public Instagram stories anonymously — enter a username and view current stories right in your browser. No login, no app, and nothing is tied to your Instagram account.";
export const STORY_VIEWER_URL = "https://scaninsta.com/anonymous-story-viewer";
export const STORY_VIEWER_H1 = "Watch Instagram Stories Anonymously";
export const STORY_VIEWER_SUBTITLE =
  "Enter a public username and view current stories in your browser — no login, no password, nothing installed, and nothing is tied to your Instagram account.";

export const STORY_LOOKUP_NOTICE = "Works with currently active Stories from public accounts only.";

export const STORY_VIEWER_HOW_IT_WORKS = [
  "Enter a username",
  "We read the public stories",
  "View them here",
] as const;

export const STORY_VIEWER_WHAT_YOU_CAN_SEE = [
  { title: "Current stories", text: "See the public stories an account currently has available." },
  { title: "Story media", text: "View the public images and videos attached to those stories." },
  { title: "Posted time", text: "Check when each available story was posted, when that field is available." },
  { title: "No login required", text: "Look up public stories without signing in to Instagram or connecting an account." },
] as const;

export const STORY_VIEWER_HOW_ANONYMOUS_WORKS = [
  "ScanInsta does not require you to sign in to Instagram or connect your Instagram account.",
  "Story lookups are handled through ScanInsta rather than through your own Instagram session.",
  "Only publicly available content can be viewed.",
] as const;

export const STORY_VIEWER_CANNOT_SEE = [
  "Private account Stories",
  "Expired Stories",
  "Non-public Stories",
  "Story viewer lists",
  "Close Friends-only content",
] as const;

export const STORY_VIEWER_USE_CASES = [
  "Check recent content before a collaboration",
  "Follow a competitor's recent public content",
  "Reference recent public Stories for research",
  "Browse recent public Stories without connecting your Instagram account",
] as const;

export const STORY_VIEWER_FAQ = [
  {
    question: "Can I watch Instagram stories anonymously?",
    answer:
      "ScanInsta is designed to view publicly available Stories without requiring you to sign in to Instagram or connect your Instagram account.",
  },
  {
    question: "Do I need an Instagram account to view stories?",
    answer: "No. ScanInsta does not require an Instagram login to use its public-data viewers.",
  },
  {
    question: "Will the account know I viewed their story?",
    answer:
      "ScanInsta does not require you to sign in to Instagram or connect your Instagram account, so the lookup is not tied to your Instagram account. Only publicly available Stories are supported.",
  },
  {
    question: "Can I view stories from a private account?",
    answer: "No. Only publicly available content is supported.",
  },
  {
    question: "Can I see a story after it expires?",
    answer:
      "No. This viewer is intended for currently available public Stories. If the account owner keeps a Story visible as a Highlight, you can view public Highlights with the Instagram Highlights Viewer.",
    links: [{ href: "/highlights-viewer", label: "Instagram Highlights Viewer" }],
  },
  {
    question: "Do I need to install an app?",
    answer: "No. ScanInsta is browser-based, so there is nothing to install.",
  },
  {
    question: "Is ScanInsta free?",
    answer:
      "Yes. Anonymous Story Viewer includes 1 free Story lookup per day. A lookup checks one public account's active Stories, and browsing every Story returned by that lookup does not use additional lookups. Paid lookups with active Stories use 5 credits; paid accounts are not charged when no active Stories are found.",
  },
  {
    question: "What's the difference between stories and highlights?",
    answer:
      "Stories are currently available temporary content. Highlights are Stories the account owner chooses to keep visible on their profile.",
    links: [{ href: "/highlights-viewer", label: "Instagram Highlights Viewer" }],
  },
] as const;

const STORY_FREE_TIER_QUESTIONS = new Set(["Is ScanInsta free?"]);

export function buildStoryViewerFaqSchema(freeTierEnabled = true) {
  const items = freeTierEnabled
    ? STORY_VIEWER_FAQ
    : STORY_VIEWER_FAQ.filter((item) => !STORY_FREE_TIER_QUESTIONS.has(item.question));
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer },
    })),
  };
}

export function buildStoryViewerWebApplicationSchema(freeTierEnabled = true) {
  return {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: "ScanInsta Anonymous Story Viewer",
    url: STORY_VIEWER_URL,
    applicationCategory: "UtilitiesApplication",
    operatingSystem: "Any",
    offers: {
      "@type": "AggregateOffer",
      lowPrice: freeTierEnabled ? "0" : "9",
      highPrice: "79",
      offerCount: freeTierEnabled ? "4" : "3",
      priceCurrency: "USD",
    },
  };
}

export const STORY_VIEWER_BREADCRUMB_SCHEMA = {
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: [
    {
      "@type": "ListItem",
      position: 1,
      name: "Home",
      item: "https://scaninsta.com/",
    },
    {
      "@type": "ListItem",
      position: 2,
      name: "Anonymous Story Viewer",
      item: STORY_VIEWER_URL,
    },
  ],
};

export const STORY_VIEWER_PUBLIC_DATA_STATEMENT =
  "ScanInsta only works with publicly available Instagram data. ScanInsta is an independent tool and is not affiliated with, endorsed by, or sponsored by Instagram or Meta.";
