import { FREE_TIER_FAQ_ANSWER } from "@/lib/faq";

export const HIGHLIGHTS_VIEWER_TITLE = "Instagram Highlights Viewer — View Public Story Highlights";
export const HIGHLIGHTS_VIEWER_DESCRIPTION = "View a public Instagram account's story highlights — the highlights list, their covers and the media inside. No login, no app, nothing to install. Free to start.";
export const HIGHLIGHTS_VIEWER_DESCRIPTION_PAID = "View a public Instagram account's story highlights — the highlights list, their covers and the media inside. No login, no app, nothing to install.";
export const HIGHLIGHTS_VIEWER_URL = "https://scaninsta.com/highlights-viewer";

export const HIGHLIGHTS_SEO_SECTION_KEYS = [
  "fullList",
  "after48Hours",
  "anonymous",
  "fullSizeCover",
  "savingMedia",
] as const;

export const HIGHLIGHTS_EXAMPLE = {
  username: "instagram",
  covers: [
    { title: "close friends", src: "/highlights-viewer-instagram-close-friends.jpg" },
    { title: "🎤🎶🎸", src: "/highlights-viewer-instagram-music.jpg" },
    { title: "what’s new", src: "/highlights-viewer-instagram-whats-new.jpg" },
  ],
  expanded: {
    title: "what’s new",
    src: "/highlights-viewer-instagram-whats-new-detail.jpg",
    publishedAt: "2026-01-26T18:57:40.000Z",
    publishedLabel: "Jan 26, 2026",
  },
} as const;

export const HIGHLIGHTS_VIEWER_FAQ = [
  {
    question: "How do I view Instagram highlights without logging in?",
    answer: "Enter the public account's username and select View Highlights. ScanInsta shows the public highlight collections returned for that account. Open a highlight to see its available media in your browser.",
  },
  {
    question: "Can I view highlights from a private account?",
    answer: "No. Only publicly available highlights can be viewed.",
  },
  {
    question: "Can I download highlights from this page?",
    answer: "No. ScanInsta's Highlights Viewer is for viewing publicly available highlights in the browser and does not provide a download feature.",
  },
  {
    question: "What's the difference between Instagram Stories and Highlights?",
    answer: "Stories are temporary content. Highlights are collections of Stories that the account owner chooses to keep on their Profile for longer-term viewing.",
  },
  {
    question: "Can I see who viewed a highlight?",
    answer: "No. ScanInsta does not provide viewer lists.",
  },
  {
    question: "How many highlights can I see for an account?",
    answer: "ScanInsta shows the public highlights returned for the account. The number depends on how many public highlights that account currently has available.",
  },
  { question: "Is ScanInsta free?", answer: FREE_TIER_FAQ_ANSWER },
  {
    question: "Do I need to install an app?",
    answer: "No. ScanInsta is browser-based, so you can view public highlights without installing an app.",
  },
] as const;

const HIGHLIGHTS_FREE_TIER_QUESTIONS = new Set(["Is ScanInsta free?"]);

export function buildHighlightsFaqSchema(
  items: ReadonlyArray<{ question: string; answer: string }>,
) {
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

export function buildHighlightsViewerFaqSchema(freeTierEnabled = true) {
  const items = freeTierEnabled
    ? HIGHLIGHTS_VIEWER_FAQ
    : HIGHLIGHTS_VIEWER_FAQ.filter((item) => !HIGHLIGHTS_FREE_TIER_QUESTIONS.has(item.question));
  return buildHighlightsFaqSchema(items);
}

export function buildHighlightsViewerWebApplicationSchema(freeTierEnabled = true) {
  return {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: "ScanInsta Highlights Viewer",
    url: HIGHLIGHTS_VIEWER_URL,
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
