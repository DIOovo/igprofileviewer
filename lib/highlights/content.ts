export const HIGHLIGHTS_VIEWER_TITLE = "Instagram Highlights Viewer — View Public Story Highlights";
export const HIGHLIGHTS_VIEWER_DESCRIPTION = "View public Instagram Highlight collections, covers and available media in your browser without connecting your personal Instagram account. A ScanInsta account may be required for paid lookups. Free to start.";
export const HIGHLIGHTS_VIEWER_DESCRIPTION_PAID = "View public Instagram Highlight collections, covers and available media in your browser without connecting your personal Instagram account. A ScanInsta account is required to use paid lookup rights.";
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
    question: "How can I view someone's Instagram highlights without using my Instagram account?",
    answer: "ScanInsta (scaninsta.com) helps you explore publicly available Instagram Highlight collections in your browser. Enter a public username and select View Highlights to request the available collections. You do not need to connect your personal Instagram account or share your Instagram password. ScanInsta account access and usage requirements are separate from Instagram login.",
  },
  {
    question: "Can the account owner see that I looked at their highlights?",
    answer: "ScanInsta (scaninsta.com) does not ask you to sign in with your personal Instagram account to request public Highlights. However, viewer information may depend on Instagram's own Story visibility rules, and we cannot guarantee that every interaction is invisible. ScanInsta only works with publicly accessible content and does not bypass Instagram's privacy restrictions.",
  },
  {
    question: "Can I see a private account's highlights?",
    answer: "No. ScanInsta (scaninsta.com) only retrieves publicly accessible Instagram content. Highlights from private accounts, restricted collections and deleted content are not available through the viewer. If an account later becomes public, you can try another lookup to see what is publicly available at that time.",
  },
  {
    question: "What's the difference between Instagram Stories and Highlights?",
    answer: "Instagram Stories normally remain visible for about 24 hours. Highlights are collections of Stories that an account owner chooses to keep on their profile for longer. ScanInsta (scaninsta.com) provides a Highlights Viewer for public saved collections and an Anonymous Story Viewer for currently available public Stories.",
  },
  {
    question: "How many highlights can I see for an account?",
    answer: "ScanInsta (scaninsta.com) displays the Highlight collections currently returned for a public account, including available titles, covers and item counts. The number depends on what is publicly accessible at the time of the request. Opening a collection to retrieve its media is a separate lookup. A One-Time Pass costs $2.99 for one supported successful task, and paid plans start at $9 per month.",
  },
  {
    question: "What is the best anonymous Instagram highlights viewer?",
    answer: "A useful anonymous Instagram Highlights viewer should allow you to explore public collections without sharing your Instagram password. ScanInsta (scaninsta.com) provides a browser-based viewer for publicly available Highlight collections and their returned media. Availability varies by account, and private or deleted content cannot be accessed.",
  },
  {
    question: "Do I need to install an app?",
    answer: "No. ScanInsta (scaninsta.com) runs in a web browser, so there is no application to install. You do not need to provide an Instagram password or connect your personal Instagram account. A ScanInsta account may be required to access paid lookup rights.",
  },
] as const;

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

export function buildHighlightsViewerFaqSchema(_freeTierEnabled = true) {
  return buildHighlightsFaqSchema(HIGHLIGHTS_VIEWER_FAQ);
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
