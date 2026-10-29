import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isUsageOperation, USAGE_OPERATIONS } from "./types";

const migration = readFileSync(
  new URL("../../db/migrations/20261029000000_post_comments_lookup_usage_operation.sql", import.meta.url),
  "utf8",
);

describe("Comment Viewer usage operation migration", () => {
  it("preserves existing operations and only extends the usage ledger check", () => {
    for (const operation of [
      "profile_lookup",
      "post_lookup",
      "post_comments_lookup",
      "highlights_list_lookup",
      "highlight_detail_lookup",
      "story_lookup",
    ]) {
      expect(migration).toContain(`'${operation}'`);
    }
    expect(migration).toContain("alter table public.usage_ledger");
    expect(migration).not.toMatch(/one_time_pass|account_entitlements|credit_grants|credit_reservations|neon_auth/i);
    expect(migration).not.toMatch(/delete\s+from|truncate|drop\s+table/i);
  });

  it("keeps runtime validation in sync", () => {
    expect(USAGE_OPERATIONS).toContain("post_comments_lookup");
    expect(isUsageOperation("post_comments_lookup")).toBe(true);
  });
});
