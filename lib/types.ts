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
  | "FREE_TIER_DISABLED"
  | "NOT_FOUND"
  | "PRIVATE"
  | "BOT_VERIFICATION_REQUIRED"
  | "BOT_VERIFICATION_UNAVAILABLE"
  | "FREE_DAILY_LIMIT_REACHED"
  | "FREE_VIEWER_DAILY_LIMIT_REACHED"
  | "FREE_VIEWER_LOOKUP_IN_PROGRESS"
  | "FREE_VIEWER_BUDGET_REACHED"
  | "MONTHLY_CREDIT_LIMIT_REACHED"
  | "AUTH_REQUIRED"
  | "ONE_TIME_PASS_REQUIRED"
  | "PASS_OPERATION_CONFLICT"
  | "INVALID_PAYMENT_METHOD"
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
  actionUrl?: string;
  freeResetsAt?: string;
};

export type ProfileResponse =
  | { ok: true; profile: InstagramProfile }
  | { ok: false; error: ProfileError };

export interface InstagramPostDetail {
  id: string;
  url: string;
  caption: string | null;
  thumbnailUrl: string | null;
  mediaUrl: string | null;
  mediaType: "image" | "video" | "carousel" | null;
  authorUsername: string;
  authorDisplayName: string | null;
  publishedAt: string | null;
  likeCount: number | null;
  commentCount: number | null;
}

export type PostLookupErrorCode =
  | "INVALID_POST_URL"
  | "PRIVATE_OR_UNAVAILABLE"
  | "DELETED"
  | "NOT_FOUND"
  | "FREE_TIER_DISABLED"
  | "BOT_VERIFICATION_REQUIRED"
  | "BOT_VERIFICATION_UNAVAILABLE"
  | "FREE_DAILY_LIMIT_REACHED"
  | "FREE_VIEWER_DAILY_LIMIT_REACHED"
  | "FREE_VIEWER_BUDGET_REACHED"
  | "MONTHLY_CREDIT_LIMIT_REACHED"
  | "AUTH_REQUIRED"
  | "ONE_TIME_PASS_REQUIRED"
  | "PASS_OPERATION_CONFLICT"
  | "INVALID_PAYMENT_METHOD"
  | "UPSTREAM_TIMEOUT"
  | "UPSTREAM_ERROR"
  | "UPSTREAM_UNAVAILABLE"
  | "INSUFFICIENT_CREDITS"
  | "CONFIGURATION_ERROR"
  | "RATE_LIMITED"
  | "NETWORK_ERROR"
  | "INTERNAL";

export type PostLookupResponse =
  | { ok: true; post: InstagramPostDetail }
  | {
      ok: false;
      error: {
        code: PostLookupErrorCode;
        message: string;
        pricingUrl?: string;
        actionUrl?: string;
      };
    };

export type CommentSort = "top" | "recent";
export type CommentBillingMode = "free" | "credits";
export type ViewerBillingMode = "free" | "credits" | "pass";
export type ViewerTool = "profile" | "post" | "highlights" | "story";

export interface InstagramCommentAuthor {
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  verified: boolean | null;
}

export interface InstagramPostComment {
  id: string;
  text: string;
  url: string | null;
  author: InstagramCommentAuthor;
  publishedAt: string | null;
  likeCount: number | null;
  replyCount: number | null;
  likedByCreator: boolean | null;
}

export type CommentsLookupErrorCode =
  | "INVALID_POST_URL"
  | "INVALID_SORT"
  | "INVALID_PAGE_STATE"
  | "PRIVATE_OR_UNAVAILABLE"
  | "DELETED"
  | "NOT_FOUND"
  | "BOT_VERIFICATION_REQUIRED"
  | "BOT_VERIFICATION_UNAVAILABLE"
  | "FREE_COMMENT_DAILY_LIMIT_REACHED"
  | "FREE_COMMENT_BUDGET_REACHED"
  | "MONTHLY_CREDIT_LIMIT_REACHED"
  | "AUTH_REQUIRED"
  | "UPSTREAM_TIMEOUT"
  | "UPSTREAM_ERROR"
  | "UPSTREAM_UNAVAILABLE"
  | "INSUFFICIENT_CREDITS"
  | "CONFIGURATION_ERROR"
  | "RATE_LIMITED"
  | "NETWORK_ERROR"
  | "INTERNAL";

export type CommentsLookupResponse =
  | {
      ok: true;
      postUrl: string;
      sort: CommentSort;
      comments: InstagramPostComment[];
      total: number | null;
      page: number;
      hasMore: boolean;
      nextPageToken: string | null;
    }
  | {
      ok: false;
      error: {
        code: CommentsLookupErrorCode;
        message: string;
        actionUrl?: string;
      };
    };

export interface InstagramHighlightSummary {
  id: string;
  title: string;
  coverUrl: string | null;
  itemCount: number | null;
}

export interface InstagramHighlightItem {
  id: string;
  mediaUrl: string | null;
  thumbnailUrl: string | null;
  mediaType: "image" | "video" | null;
  publishedAt: string | null;
  durationSeconds: number | null;
  caption: string | null;
  authorUsername: string | null;
  authorDisplayName: string | null;
  authorAvatarUrl: string | null;
  authorVerified: boolean | null;
}

export type HighlightsErrorCode =
  | "INVALID_USERNAME"
  | "INVALID_HIGHLIGHT_ID"
  | "PRIVATE_OR_UNAVAILABLE"
  | "NO_HIGHLIGHTS"
  | "HIGHLIGHT_UNAVAILABLE"
  | "FREE_TIER_DISABLED"
  | "BOT_VERIFICATION_REQUIRED"
  | "BOT_VERIFICATION_UNAVAILABLE"
  | "FREE_DAILY_LIMIT_REACHED"
  | "FREE_VIEWER_DAILY_LIMIT_REACHED"
  | "FREE_VIEWER_BUDGET_REACHED"
  | "MONTHLY_CREDIT_LIMIT_REACHED"
  | "AUTH_REQUIRED"
  | "ONE_TIME_PASS_REQUIRED"
  | "PASS_OPERATION_CONFLICT"
  | "INVALID_PAYMENT_METHOD"
  | "UPSTREAM_TIMEOUT"
  | "PROVIDER_ERROR"
  | "UPSTREAM_UNAVAILABLE"
  | "INSUFFICIENT_CREDITS"
  | "CONFIGURATION_ERROR"
  | "RATE_LIMITED"
  | "NETWORK_ERROR"
  | "INTERNAL";

export type HighlightsListResponse =
  | { ok: true; username: string; highlights: InstagramHighlightSummary[] }
  | { ok: false; error: { code: HighlightsErrorCode; message: string; pricingUrl?: string; actionUrl?: string } };

export type HighlightDetailResponse =
  | { ok: true; highlightId: string; items: InstagramHighlightItem[] }
  | { ok: false; error: { code: HighlightsErrorCode; message: string; pricingUrl?: string; actionUrl?: string } };

export interface InstagramStoryAuthor {
  username: string;
  displayName: string | null;
  verified: boolean | null;
}

export interface InstagramStoryItem {
  id: string;
  mediaType: "image" | "video";
  mediaUrl: string;
  thumbnailUrl: string | null;
  durationSeconds: number | null;
  publishedAt: string | null;
  caption: string | null;
  author: InstagramStoryAuthor | null;
}

export type StoryLookupErrorCode =
  | "STORY_LOOKUP_DISABLED"
  | "FREE_TIER_DISABLED"
  | "INVALID_USERNAME"
  | "ACCOUNT_NOT_FOUND"
  | "PRIVATE_OR_UNAVAILABLE"
  | "BOT_VERIFICATION_REQUIRED"
  | "BOT_VERIFICATION_UNAVAILABLE"
  | "FREE_STORY_DAILY_LIMIT_REACHED"
  | "FREE_VIEWER_DAILY_LIMIT_REACHED"
  | "FREE_VIEWER_BUDGET_REACHED"
  | "MONTHLY_CREDIT_LIMIT_REACHED"
  | "AUTH_REQUIRED"
  | "ONE_TIME_PASS_REQUIRED"
  | "PASS_OPERATION_CONFLICT"
  | "INVALID_PAYMENT_METHOD"
  | "UPSTREAM_TIMEOUT"
  | "PROVIDER_ERROR"
  | "UPSTREAM_UNAVAILABLE"
  | "INSUFFICIENT_CREDITS"
  | "CONFIGURATION_ERROR"
  | "RATE_LIMITED"
  | "NETWORK_ERROR"
  | "INTERNAL";

export type StoryLookupResponse =
  | {
      ok: true;
      status: "ACTIVE_STORIES" | "NO_ACTIVE_STORIES";
      account: { username: string };
      stories: InstagramStoryItem[];
    }
  | {
      ok: false;
      error: {
        code: StoryLookupErrorCode;
        message: string;
        pricingUrl?: string;
        actionUrl?: string;
      };
    };
