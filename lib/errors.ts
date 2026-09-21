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
