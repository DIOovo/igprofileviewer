import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  new URL("../../db/migrations/20261016000000_one_time_pass.sql", import.meta.url),
  "utf8",
);

describe("One-Time Pass migration guarantees", () => {
  it("keeps Passes separate from credits and makes each paid order unique", () => {
    expect(migration).toContain("create table if not exists public.one_time_pass_grants");
    expect(migration).toContain("source_order_id text not null unique");
    expect(migration).toContain("passes_total integer not null default 1");
    expect(migration).not.toContain("expires_at");
  });

  it("serializes account reservations and protects task retries with operation IDs and leases", () => {
    expect(migration).toContain("operation_id uuid not null unique");
    expect(migration).toContain("pg_advisory_xact_lock");
    expect(migration).toContain("lease_token uuid not null");
    expect(migration).toContain("'already_committed'::text");
    expect(migration).toContain("'in_progress'::text");
    expect(migration).toContain("interval '15 minutes'");
    expect(migration).toContain("for v_stale in");
    expect(migration).toContain("status = 'released', released_at = now()");
  });

  it("restores failed reservations once and never restores committed reservations", () => {
    expect(migration).toContain("v_reservation.status <> 'reserved'");
    expect(migration).toContain("passes_remaining = least(passes_total, passes_remaining + 1)");
    expect(migration).toContain("and status = 'reserved'");
  });

  it("binds a Highlights list reservation to its authorized detail IDs", () => {
    expect(migration).toContain("allowed_continuation_fingerprints text[]");
    expect(migration).toContain("prepare_highlights_pass");
    expect(migration).toContain("claim_highlight_detail_pass");
    expect(migration).toContain("p_highlight_fingerprint = any(v_reservation.allowed_continuation_fingerprints)");
    expect(migration).toContain("v_reservation.request_fingerprint <> p_list_fingerprint");
    expect(migration).toContain("'different_detail'::text");
    expect(migration).toContain("'already_committed'::text");
  });

  it("grants only pass_1 inside the atomic verified webhook transaction", () => {
    expect(migration).toContain("when 'one_time_pass' then");
    expect(migration).toContain("p_sku <> 'pass_1'");
    expect(migration).toContain("on conflict (source_order_id) do nothing");
    expect(migration).toContain("set status = 'processed', processed_at = now()");
  });

  it("uses bounded operations and does not grant table access to public", () => {
    for (const operation of [
      "profile_lookup", "post_lookup", "highlights_list_lookup",
      "highlight_detail_lookup", "story_lookup",
    ]) expect(migration).toContain(`'${operation}'`);
    expect(migration).toContain("revoke all on public.one_time_pass_grants from public");
    expect(migration).toContain("security invoker set search_path = public, pg_temp");
  });
});
