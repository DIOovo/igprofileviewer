type ComparisonRow = {
  tool: keyof typeof viewerTools;
  competitor: string;
};

export type ViewerComparison = {
  slug: string;
  name: string;
  title: string;
  description: string;
  intro: string;
  rows: readonly ComparisonRow[];
  scaninstaFit: string;
  competitorFit: string;
  pricing: string;
  pricingHref: string;
  faqs: readonly { question: string; answer: string }[];
  sources: readonly { label: string; href: string }[];
};

export const comparisonIndexPath = "/vs";
export const comparisonReviewDate = "2026-12-24";

export const viewerTools = {
  highlights: {
    label: "Saved Highlights",
    linkLabel: "Highlights Viewer",
    href: "/highlights-viewer",
    description: "Start with a public username. The free lookup covers the list of available Highlights. Opening an individual collection uses Credits.",
  },
  post: {
    label: "Public posts and Reels",
    linkLabel: "Post Viewer",
    href: "/post-viewer",
    description: "Open a single publication from its post or Reel link. See the available media, caption and engagement counts.",
  },
  tagged: {
    label: "Posts that tag an account",
    linkLabel: "Tagged Viewer",
    href: "/tagged-viewer",
    description: "Enter a public username to preview posts published by others that tag it. Cards show thumbnails, publishers and available post dates.",
  },
} as const;

export const viewerComparisons = [
  {
    slug: "dolphinradar",
    name: "DolphinRadar",
    title: "DolphinRadar Alternative for Instagram Viewing | ScanInsta",
    description: "Compare ScanInsta and DolphinRadar for viewing public Instagram Posts, Highlights and tagged photos. See inputs, free access and tracking options.",
    intro: "Choose ScanInsta if you have a link to a specific post or want a short preview of a public account’s tagged photos. DolphinRadar puts several types of public content in one profile dashboard and offers separate plans for ongoing monitoring.",
    rows: [
      { tool: "highlights", competitor: "Public Highlights appear alongside other content in its profile viewer. Its support site documents free viewing by username." },
      { tool: "post", competitor: "The Post Viewer opens a public profile by username and lets you browse posts and Reels, with content and date filters in its dashboard." },
      { tool: "tagged", competitor: "Its public viewer dashboard has a Tagged tab. The product changelog describes a card that separates the publisher, collaborators and tagged accounts." },
    ],
    scaninstaFit: "Start with the exact URL if someone sent you a public Reel or feed post. For an event or venue, use Tagged Viewer to find publications from other publishers, then follow the original link for context.",
    competitorFit: "Start with DolphinRadar if you have an account name and want to explore different content types in one dashboard. Its paid tracking plans are designed for repeated monitoring of one account and advertise emailed reports.",
    pricing: "DolphinRadar documents free public viewing and sells tracking separately. Its plan page displayed $4.49 per month for the monthly subscription for one tracked account when reviewed. Check the plan page for the current term, price and included reports.",
    pricingHref: "https://www.dolphinradar.com/plan",
    faqs: [
      { question: "Can both tools show posts that tag a public account?", answer: "Yes. ScanInsta has a separate Tagged Viewer by username. DolphinRadar describes a Tagged tab in its viewer dashboard, with cards for authors and tagged accounts." },
      { question: "What if I only have the Instagram post link?", answer: "Paste it into ScanInsta Post Viewer to open that publication directly. Start with the username in DolphinRadar if you want to browse around a profile." },
      { question: "What do DolphinRadar’s subscriptions add?", answer: "The subscription page lists monitoring for one account and emailed activity reports. Free public viewing is described on a separate support page." },
    ],
    sources: [
      { label: "DolphinRadar Post Viewer", href: "https://www.dolphinradar.com/web-viewer-for-instagram" },
      { label: "DolphinRadar public Highlights help", href: "https://support.dolphinradar.com/instagram-viewer/which-instagram-story-viewers-can-i-use-for-free" },
      { label: "DolphinRadar Tagged tab changelog", href: "https://blog.dolphinradar.com/instagram-tracking-blog/changelog-product-updates-at-dolphin-radar" },
    ],
  },
  {
    slug: "mollygram",
    name: "Mollygram",
    title: "Mollygram Alternative for Public Instagram Posts | ScanInsta",
    description: "Compare Mollygram and ScanInsta for public Instagram Highlights, posts and Reels. See when to search by username and when to paste a direct link.",
    intro: "Mollygram starts with a public username or profile link and is useful when you want to browse what an account has shared. ScanInsta has dedicated tools for opening a particular post link or finding public posts in which other publishers tagged a profile.",
    rows: [
      { tool: "highlights", competitor: "The main viewer lists Highlights as one of the available content types. It accepts a public username or profile URL." },
      { tool: "post", competitor: "Its public profile viewer includes browsing for Reels, photos and videos tied to that profile." },
      { tool: "tagged", competitor: "The public feature list covers Stories, Highlights, Reels, photos and videos. Tagged-post search has no dedicated entry in that list." },
    ],
    scaninstaFit: "Use Post Viewer when you already know which publication to open. If you are looking up appearances by a public venue or artist in someone else’s posts, use Tagged Viewer and check the publisher shown on each card.",
    competitorFit: "Use Mollygram to move through a public profile’s own content by username or profile URL. That starting point is useful when you remember the profile but have lost the individual post or Reel link.",
    pricing: "Mollygram describes its public browser viewer as free. Review the tool’s home page for the public content types it lists.",
    pricingHref: "https://mollygram.com/",
    faqs: [
      { question: "Can I open Highlights in either viewer?", answer: "Yes. Mollygram includes public Highlights in its profile view. ScanInsta has a dedicated Highlights Viewer by username, with a free list lookup after signing in." },
      { question: "Which viewer should I use if a friend sent me a Reel link?", answer: "Use ScanInsta Post Viewer for the exact Reel link. If you only remember the account name, a profile-based viewer such as Mollygram lets you browse its available Reels." },
      { question: "Does a profile’s photo grid show all the posts that tag it?", answer: "The grid shows what the account has published. A tagged-post lookup looks for available publications by other accounts that tag the profile you entered." },
    ],
    sources: [{ label: "Mollygram public viewer and FAQ", href: "https://mollygram.com/" }],
  },
  {
    slug: "inflact",
    name: "Inflact",
    title: "Inflact Alternative for Public Instagram Viewing | ScanInsta",
    description: "Compare ScanInsta and Inflact for public Instagram Highlights and Posts. See which tools fit quick lookups and what each site offers on paid plans.",
    intro: "ScanInsta opens specific public Instagram content from a username or a post link. Inflact combines public content viewers with a wider set of influencer search, profile analytics and tracking features.",
    rows: [
      { tool: "highlights", competitor: "Its standalone Highlights Viewer starts with a public username and displays available saved collections." },
      { tool: "post", competitor: "The Profile Viewer starts from a public username and lets you browse recent posts as part of the account’s public content." },
      { tool: "tagged", competitor: "Its public profile viewer documents posts, Stories, Highlights and Reels. A standalone tagged-post search is unconfirmed in the reviewed viewer pages." },
    ],
    scaninstaFit: "Pick the viewer that matches the information you already have. Use a post link for the caption and counts of one publication, or start with a public handle for available Highlights or posts from other publishers that tag the account.",
    competitorFit: "Inflact is relevant when choosing creators to work with or reviewing several accounts over time. Its pricing page lists influencer discovery, profile tracking and analytics alongside content-viewing features. Compare the allowances for the workflow you need.",
    pricing: "Inflact’s pricing table lists a $0 tier and displayed a $65 monthly price for its Research plan when reviewed. It lists different allowances and prices across billing periods.",
    pricingHref: "https://inflact.com/pricing/",
    faqs: [
      { question: "Is there an Inflact alternative for opening one public Instagram link?", answer: "ScanInsta Post Viewer accepts a public post or Reel URL and returns the available media and counts for that publication. Inflact’s Profile Viewer starts from an account username." },
      { question: "How does the free ScanInsta Highlights lookup work?", answer: "After signing in to ScanInsta, you can look up the available Highlights list once per UTC day, subject to availability. Opening a collection uses Credits." },
      { question: "Where can I compare Inflact’s subscription allowances?", answer: "Inflact publishes the allowances for profile and content viewing, tracking and analytics in its pricing table. Check the billing period and the specific row you need." },
    ],
    sources: [
      { label: "Inflact Profile Viewer", href: "https://inflact.com/instagram-profile-viewer/" },
      { label: "Inflact Highlights Viewer", href: "https://inflact.com/instagram-profile-viewer/highlights/" },
    ],
  },
  {
    slug: "anonyig",
    name: "AnonyIG",
    title: "AnonyIG Alternative for Instagram Posts and Highlights",
    description: "Compare AnonyIG and ScanInsta for public Instagram Highlights, posts and tagged photos. Check how the tools differ by input and available results.",
    intro: "AnonyIG is a free browser tool for browsing a profile’s public Stories, Highlights and other posts. Use ScanInsta when you need the media and counts for one post link or want to check what other publishers have tagged with a public username.",
    rows: [
      { tool: "highlights", competitor: "The public viewer includes saved Highlights. It asks for the account username to find the collection." },
      { tool: "post", competitor: "The main viewer advertises access to public posts and Reels as part of browsing by username." },
      { tool: "tagged", competitor: "Its published tool list covers Stories, Highlights, profiles and general post viewing. A tagged-post search is unconfirmed in that list." },
    ],
    scaninstaFit: "Choose Post Viewer when the link matters more than the account’s grid, such as comparing the captions of two posts shared in a discussion. Use Tagged Viewer to see who published the visible tagged posts about a public location or brand.",
    competitorFit: "AnonyIG is a direct choice for browsing publicly available items from a profile when your starting point is the username. Its FAQ lists public Stories, Highlights, posts and Reels together.",
    pricing: "AnonyIG’s public FAQ lists free viewing for Stories, Highlights, Reels and posts and says the viewer has no premium tier.",
    pricingHref: "https://anonyig.com/en2/",
    faqs: [
      { question: "Which is better for a link to one public Instagram post?", answer: "ScanInsta Post Viewer opens the specific URL you supply. AnonyIG’s main viewer starts with a username and shows the content available from that profile." },
      { question: "Can I check a profile’s saved Highlights?", answer: "Both sites list public Highlights. On ScanInsta, enter a public username to check the available list. Its free allowance covers that list lookup after signing in." },
      { question: "Where do I see who published a tagged photo?", answer: "ScanInsta Tagged Viewer shows the original publisher on each available card. The username you enter is the account tagged in those posts." },
    ],
    sources: [
      { label: "AnonyIG public viewer and feature list", href: "https://anonyig.com/en2/" },
      { label: "AnonyIG Highlights Viewer", href: "https://anonyig.com/en1/instagram-highlights-viewer/" },
    ],
  },
] as const satisfies readonly ViewerComparison[];

export type ComparisonPath = typeof comparisonIndexPath | `/vs/${typeof viewerComparisons[number]["slug"]}`;
export const comparisonPaths: ComparisonPath[] = [
  comparisonIndexPath,
  ...viewerComparisons.map(({ slug }) => `/vs/${slug}` as const),
];
