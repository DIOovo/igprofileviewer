import { describe, expect, it } from "vitest";
import { ERROR_COPY } from "./errors";
import type { ProfileErrorCode } from "./types";

describe("frontend error copy", () => {
  it.each([
    "INVALID_USERNAME",
    "NOT_FOUND",
    "PRIVATE",
    "BOT_VERIFICATION_REQUIRED",
    "RATE_LIMITED",
    "UPSTREAM_TIMEOUT",
    "UPSTREAM_UNAVAILABLE",
    "INSUFFICIENT_CREDITS",
    "CONFIGURATION_ERROR",
    "NETWORK_ERROR",
    "INTERNAL",
  ] satisfies ProfileErrorCode[])("has safe copy for %s", (code) => {
    const copy = ERROR_COPY[code];
    expect(copy.title.length).toBeGreaterThan(0);
    expect(copy.description.length).toBeGreaterThan(0);
    expect(`${copy.title} ${copy.description}`).not.toMatch(
      /SocialCrawl|credit balance|API key|Redis|Turnstile secret/i,
    );
  });
});
