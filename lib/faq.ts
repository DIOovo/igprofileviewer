export interface FaqItem {
  question: string;
  answer: string;
}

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
    question: "Is it free?",
    answer:
      "Yes. ScanInsta is free to use. You can look up public Instagram profiles without paying.",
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
];