import type { ProfileErrorCode } from "./types";

export interface ErrorCopy {
  title: string;
  description: string;
  retryable: boolean;
}

export const ERROR_COPY: Record<ProfileErrorCode, ErrorCopy> = {
  PROFILE_LOOKUP_DISABLED: {
    title: "Profile lookup is temporarily unavailable",
    description: "We're making improvements and will be back soon.",
    retryable: false,
  },
  FREE_TIER_DISABLED: {
    title: "Free tier is temporarily unavailable",
    description: "Free lookups are currently disabled. Please try again later or view our pricing plans.",
    retryable: false,
  },
  PRIVATE: {
    title: "This profile is private",
    description:
      "ScanInsta only shows publicly available profiles. Private accounts cannot be viewed with this tool.",
    retryable: false,
  },
  NOT_FOUND: {
    title: "Profile not found",
    description:
      "We couldn't find a public Instagram account with that username. Check the spelling and try again.",
    retryable: true,
  },
  INVALID_USERNAME: {
    title: "Enter a valid username",
    description:
      "Usernames can contain letters, numbers, periods, and underscores.",
    retryable: true,
  },
  BOT_VERIFICATION_REQUIRED: {
    title: "Verification required",
    description: "Please complete the verification and try again.",
    retryable: false,
  },
  BOT_VERIFICATION_UNAVAILABLE: {
    title: "Verification is temporarily unavailable",
    description: "Verification is temporarily unavailable. Please try again shortly.",
    retryable: false,
  },
  FREE_DAILY_LIMIT_REACHED: {
    title: "Daily lookup limit reached",
    description: "Sign in for the daily free lookup or use Credits for additional lookups.",
    retryable: false,
  },
  FREE_VIEWER_DAILY_LIMIT_REACHED: {
    title: "Daily free lookup used",
    description: "Your free lookup for this tool has been used today. Choose Credits to continue.",
    retryable: false,
  },
  FREE_VIEWER_LOOKUP_IN_PROGRESS: {
    title: "Free lookup in progress",
    description: "Please wait for the current lookup to finish, then try again.",
    retryable: true,
  },
  FREE_VIEWER_BUDGET_REACHED: {
    title: "Free viewer budget exhausted",
    description: "Today's free viewer budget is fully used. Please try again tomorrow or choose Credits.",
    retryable: false,
  },
  MONTHLY_CREDIT_LIMIT_REACHED: {
    title: "Monthly credit limit reached",
    description: "Your monthly lookup credits have been used. View plans or add extra credits to continue.",
    retryable: false,
  },
  AUTH_REQUIRED: {
    title: "Sign in required",
    description: "Sign in before using a One-Time Pass.",
    retryable: false,
  },
  ONE_TIME_PASS_REQUIRED: {
    title: "No One-Time Pass available",
    description: "Buy a One-Time Pass or choose credits to continue.",
    retryable: false,
  },
  PASS_OPERATION_CONFLICT: {
    title: "This Pass task was already submitted",
    description: "Wait for the current task to finish or start a new task.",
    retryable: false,
  },
  INVALID_PAYMENT_METHOD: {
    title: "Choose a valid payment method",
    description: "Choose credits or a One-Time Pass and try again.",
    retryable: false,
  },
  NETWORK: {
    title: "We couldn't load this profile right now.",
    description: "Please check the username or try again.",
    retryable: true,
  },
  UPSTREAM_TIMEOUT: {
    title: "We couldn't load this profile right now.",
    description: "Please check the username or try again.",
    retryable: true,
  },
  UPSTREAM_ERROR: {
    title: "We couldn't load this profile right now.",
    description: "Please check the username or try again.",
    retryable: true,
  },
  UPSTREAM_UNAVAILABLE: {
    title: "We couldn't load this profile right now.",
    description: "Profile data is temporarily unavailable. Please try again later.",
    retryable: true,
  },
  INSUFFICIENT_CREDITS: {
    title: "We couldn't load this profile right now.",
    description: "Profile data is temporarily unavailable. Please try again later.",
    retryable: true,
  },
  CONFIGURATION_ERROR: {
    title: "We couldn't load this profile right now.",
    description: "Profile data is temporarily unavailable. Please try again later.",
    retryable: false,
  },
  NETWORK_ERROR: {
    title: "We couldn't load this profile right now.",
    description: "Please check your connection and try again.",
    retryable: true,
  },
  RATE_LIMITED: {
    title: "We couldn't load this profile right now.",
    description: "Please wait a moment and try again.",
    retryable: true,
  },
  INTERNAL: {
    title: "We couldn't load this profile right now.",
    description: "Please check the username or try again.",
    retryable: true,
  },
};
