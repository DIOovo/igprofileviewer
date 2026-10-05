import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isUsageOperation, USAGE_OPERATIONS } from "./types";

const migration = readFileSync(
  new URL("../../db/migrations/20261005000000_story_lookup_usage_operation.sql", import.meta.url),
  "utf8",
);

describe("Story lookup usage operation migration", () => {
  it("preserves every existing operation and adds story_lookup", () => {
    for (const operation of [
      "profile_lookup",
      "post_lookup",
      "highlights_list_lookup",
      "highlight_detail_lookup",
      "story_lookup",
    ]) {
      expect(migration).toContain(`'${operation}'`);
    }
    expect(migration).not.toMatch(/account_entitlements|credit_grants|credit_reservations|neon_auth/i);
    expect(migration).not.toMatch(/delete\s+from|truncate|drop\s+table/i);
  });

  it("keeps TypeScript and runtime usage-operation validation in sync", () => {
    expect(USAGE_OPERATIONS).toContain("story_lookup");
    expect(isUsageOperation("story_lookup")).toBe(true);
    expect(isUsageOperation("unknown_lookup")).toBe(false);
  });
});
