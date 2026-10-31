export interface FaqItem {
  question: string;
  answer: string;
}

export const FAQ_KEYS = [
  { q: "q1", a: "a1" },
  { q: "q2", a: "a2" },
  { q: "q3", a: "a3" },
  { q: "q4", a: "a4" },
  { q: "q5", a: "a5" },
  { q: "q6", a: "a6" },
  { q: "q7", a: "a7" },
  { q: "q8", a: "a8" },
  { q: "q9", a: "a9" },
  { q: "q10", a: "a10" },
] as const;

const FREE_TIER_FAQ_KEYS = new Set(["q5", "q9"]);

export function getFilteredFaqKeys(freeTierEnabled: boolean) {
  return FAQ_KEYS.filter((key) => freeTierEnabled || !FREE_TIER_FAQ_KEYS.has(key.q));
}

export const FREE_TIER_FAQ_ANSWER =
  "Yes — each viewer tool includes 1 free lookup per UTC day after signing in to ScanInsta. Paid plans start at $9/month.";

/**
 * Single source of truth for FAQ copy. Used by both the visible FAQ
 * section and the FAQPage JSON-LD, so they always stay consistent.
 */
export const FAQ_ITEMS: FaqItem[] = [
  {
    question: "How do I view an Instagram profile?",
    answer:
      "Enter an Instagram username into the search box and press View Profile. ScanInsta reads the public page and shows the profile photo, bio, follower count, and recent posts — no login required. It works as a simple instagram page viewer right in your browser.",
  },
  {
    question: "Can I view someone's Instagram without an account?",
    answer:
      "Yes. ScanInsta works without an Instagram login. You can view a public profile without an account — just open the page and enter a username.",
  },
  {
    question: "Can I view a private Instagram profile?",
    answer:
      "No. ScanInsta only shows publicly available profile data. If an account is set to private, it cannot be viewed through this tool, and ScanInsta does not access private accounts.",
  },
  {
    question: "Do I need their password?",
    answer:
      "Never. ScanInsta only reads public profile information. We never ask for, store, or require anyone's password.",
  },
  {
    question: "Is ScanInsta free?",
    answer: FREE_TIER_FAQ_ANSWER,
  },
  {
    question: "What information can I see?",
    answer:
      "You can see a public account's profile photo, bio, follower count, following count, post count, and its recent public posts.",
  },
  {
    question: "Does it work on mobile?",
    answer:
      "Yes. ScanInsta runs in your browser, so it works on any phone. Open the site, enter a username, and view the profile — nothing to install.",
  },
  {
    question: "Is my visit visible to the account?",
    answer:
      "ScanInsta only reads publicly available profile data and does not require access to the account.",
  },
  {
    question: "Can I use this Instagram profile viewer online for free?",
    answer:
      "Yes. ScanInsta is a browser-based Instagram profile viewer with a free tier — 1 free lookup per tool per UTC day after signing in. Paid plans start at $9/month.",
  },
  {
    question: "Do I need to download anything to view a profile?",
    answer:
      "No. ScanInsta works right in your browser, so there is no download and no installation. You can look up a public Instagram profile entirely online without installing an app.",
  },
];

const FREE_TIER_QUESTIONS = new Set([
  "Is ScanInsta free?",
  "Can I use this Instagram profile viewer online for free?",
]);

function filterFaqItems(freeTierEnabled: boolean): FaqItem[] {
  if (freeTierEnabled) return FAQ_ITEMS;
  return FAQ_ITEMS.filter((item) => !FREE_TIER_QUESTIONS.has(item.question));
}

/**
 * Builds the FAQPage JSON-LD from the same FAQ_ITEMS source, so the
 * structured data always matches the visible FAQ word for word.
 */
export function buildFaqPageSchema(freeTierEnabled = true) {
  const items = filterFaqItems(freeTierEnabled);
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };
}
