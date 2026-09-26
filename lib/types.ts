export interface InstagramPost {
  id: string;
  thumbnailUrl: string;
  isVideo: boolean | null;
  url: string | null;
  authorUsername?: string | null;
}

export interface InstagramProfile {
  username: string;
  fullName: string | null;
  bio: string | null;
  avatarUrl: string | null;
  followers: number | null;
  following: number | null;
  posts: number | null;
  isVerified: boolean | null;
  recentPosts: InstagramPost[];
  recentPostsStatus: "available" | "empty" | "unavailable" | "insufficient";
  fetchedAt: string;
}

export type ProfileErrorCode =
  | "PROFILE_LOOKUP_DISABLED"
  | "NOT_FOUND"
  | "PRIVATE"
  | "BOT_VERIFICATION_REQUIRED"
  | "BOT_VERIFICATION_UNAVAILABLE"
  | "FREE_DAILY_LIMIT_REACHED"
  | "MONTHLY_CREDIT_LIMIT_REACHED"
  | "UPSTREAM_TIMEOUT"
  | "UPSTREAM_ERROR"
  | "UPSTREAM_UNAVAILABLE"
  | "INSUFFICIENT_CREDITS"
  | "CONFIGURATION_ERROR"
  | "RATE_LIMITED"
  | "INVALID_USERNAME"
  | "NETWORK"
  | "NETWORK_ERROR"
  | "INTERNAL";

export type ProfileError = {
  code: ProfileErrorCode;
  message: string;
  pricingUrl?: string;
  upgradeUrl?: string;
  upgradePlan?: "pro" | "team" | null;
  extraCreditsAvailable?: boolean;
};

export type ProfileResponse =
  | { ok: true; profile: InstagramProfile }
  | { ok: false; error: ProfileError };
