import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  new URL("../../db/migrations/20261002120000_highlights_lookup_usage_operations.sql", import.meta.url),
  "utf8",
);

describe("highlights lookup usage operation migration", () => {
  it("only extends the usage audit operation values", () => {
    expect(migration).toContain("alter table public.usage_ledger");
    expect(migration).toContain("'profile_lookup'");
    expect(migration).toContain("'post_lookup'");
    expect(migration).toContain("'highlights_list_lookup'");
    expect(migration).toContain("'highlight_detail_lookup'");
    expect(migration).not.toMatch(/account_entitlements|credit_grants|credit_reservations|neon_auth/i);
    expect(migration).not.toMatch(/delete\s+from|truncate|drop\s+table/i);
  });
});
