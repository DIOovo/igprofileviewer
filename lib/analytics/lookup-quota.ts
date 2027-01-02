const FREE_QUOTA_CODES = new Set([
  "FREE_DAILY_LIMIT_REACHED",
  "FREE_VIEWER_DAILY_LIMIT_REACHED",
  "FREE_VIEWER_BUDGET_REACHED",
  "FREE_STORY_DAILY_LIMIT_REACHED",
  "FREE_COMMENT_DAILY_LIMIT_REACHED",
  "FREE_COMMENT_BUDGET_REACHED",
]);

export function isLookupQuotaWall(code: string): boolean {
  return isFreeLookupQuotaCode(code) || code === "MONTHLY_CREDIT_LIMIT_REACHED" || code === "ONE_TIME_PASS_REQUIRED";
}

export function isFreeLookupQuotaCode(code: string): boolean {
  return FREE_QUOTA_CODES.has(code);
}

export function isSiteLookupBudgetCode(code: string): boolean {
  return code === "FREE_VIEWER_BUDGET_REACHED" || code === "FREE_COMMENT_BUDGET_REACHED";
}
