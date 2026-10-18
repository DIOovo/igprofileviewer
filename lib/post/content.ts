import { FREE_TIER_FAQ_ANSWER } from "@/lib/faq";

export const POST_VIEWER_TITLE = "Instagram Post Viewer — View Public Instagram Posts & Reels";
export const POST_VIEWER_DESCRIPTION = "View any public Instagram post — photo or video, caption, likes and comments. No login, no app, nothing to install. Free to start.";
export const POST_VIEWER_DESCRIPTION_PAID = "View any public Instagram post — photo or video, caption, likes and comments. No login, no app, nothing to install.";

export const POST_VIEWER_FAQ = [
  {
    question: "How do I view an Instagram post without logging in?",
    answer: "Paste the public Instagram post or Reel link into the viewer and select View Post. ScanInsta loads the public media, caption, author, publish time, like count, and comment count when those fields are available.",
  },
  {
    question: "Can I view a post from a private account?",
    answer: "No. Only publicly available post data can be viewed. Posts from private accounts and other unavailable content are not supported.",
  },
  {
    question: "Can I see who liked a post?",
    answer: "ScanInsta shows the public like count when available, but does not provide a list of people who liked the post.",
  },
  {
    question: "Does it work for Reels and videos?",
    answer: "Yes. Public Instagram Reel, video, photo, and carousel links are supported by the post lookup. Media availability still depends on what Instagram exposes for that public post.",
  },
  {
    question: "Can I view a post that has been deleted?",
    answer: "No. A deleted post is no longer publicly available and cannot be displayed by ScanInsta.",
  },
  {
    question: "Do I need to install an app?",
    answer: "No. ScanInsta is browser-based, so you can look up a public post without installing an app.",
  },
  { question: "Is ScanInsta free?", answer: FREE_TIER_FAQ_ANSWER },
  {
    question: "Can I see the comments on a post?",
    answer: "ScanInsta shows the public comment count when available, but does not provide the individual comment list.",
  },
] as const;

const POST_VIEWER_FREE_TIER_QUESTIONS = new Set(["Is ScanInsta free?"]);

export function buildPostViewerFaqSchema(freeTierEnabled = true) {
  const items = freeTierEnabled
    ? POST_VIEWER_FAQ
    : POST_VIEWER_FAQ.filter((item) => !POST_VIEWER_FREE_TIER_QUESTIONS.has(item.question));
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

export function buildPostViewerWebApplicationSchema(freeTierEnabled = true) {
  return {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: "ScanInsta Post Viewer",
    url: "https://scaninsta.com/post-viewer",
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
