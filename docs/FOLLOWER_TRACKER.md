# Follower Tracker

## Release scope

Authenticated manual public-account tracking, separately for followers/following.
First capture establishes a baseline. Two complete captures can be compared by
stable Instagram account IDs, including renamed users. An observed disappearance
is not proof of an unfollow. Partial lists never produce change conclusions.
No Instagram authorization, private profiles, email alerts, scheduled monitoring,
mutual-follow calculation, side-by-side target comparison, export or Pass billing.

Profile analytics use SocialCrawl `/v1/instagram/profile/full` (5 Provider Credits),
only for this new tool; the existing Profile Viewer strategy is unchanged.
Metrics cover up to 12 recent posts, including available likes/comments, average
engagement by follower count, cadence window and the provider's top sampled post.
Absent data stays null. Followers/following use `coverage=full`, one page per
explicit request, `max_pages=1`, `max_credits=10`. No automatic retries. Endpoint
UUID idempotency keys derive from the durable operation ID and path.

Official contract: https://www.socialcrawl.dev/openapi/instagram.json
Full coverage improves retrieval but does not guarantee the list is complete,
especially on large verified accounts. Counts must match and there must be no
warnings; cursor exhaustion alone is insufficient evidence. Repeated cursors,
count drift, page caps or dropped rows keep the snapshot incomplete.

## Limits and approved launch pricing

First successful page/report: 15 ScanInsta Credits. Each successful continuation:
10. Ten pages maximum per list, or 105 Credits maximum. Both directions are
independent tasks. Failed steps release their entire reservation; already
successful pages remain charged. Reopening stored data is free. A new capture
is available 24 hours after the previous completed/incomplete capture. Existing
subscriptions, packs, other tools and their quotas are unchanged.

Upstream ceiling: 5 + 10*N Provider Credits for N pages (1–10). At the previously
Growth purchase cost (£49/20,000), reconfirmed by the owner on 2026-11-11,
this is £0.03675 for one page/report and £0.25725 at ten pages.
The existing lowest nominal site-credit price ($90/12,000) makes
15 site Credits $0.1125 and 105 site Credits $0.7875 before exchange rate, fees,
taxes and infrastructure. The owner approved 15/10 Credits launch pricing on
2026-11-11. Do not silently map Provider Credits to site Credits.

Redis globally holds the worst-case budget (15/10) atomically before paid upstream
work. `TRACKER_PROVIDER_DAILY_CREDIT_CAP` defaults to 500 Provider Credits, UTC
reset. Holds are conservative: cached/failed/uncertain calls do not release them.
Redis failure denies the request and releases the site's credit reservation.
There is no free lookup allowance for this tool.

## Database and recovery

Review and apply `20261112000000_follower_tracker.sql` before deploying.
Applied to ScanInsta production on 2026-11-11 after a private backup and tests
against the actual production schema in isolated PostgreSQL. Apply as the runtime owner, or
explicitly configure only the trusted server runtime role. New table/RPCs have
PUBLIC access revoked; RLS has no browser-facing policy.

Claims serialize account/target/direction. Each paid page gets a durable UUID and
a two-minute fenced lease. Results, credit commit and usage ledger write finalize
in one transaction. Failed work releases Credits in that transaction. A lost
finalization response must not cause an unconditional refund: retry replays the
persisted result, or lease recovery refunds an uncommitted step. Never reset an
expired lease and accept a late response. New tracker visits recover expired
leases for the authenticated account; another request for that target also
recovers them. Recovery is request-driven, not a background scheduler.

Snapshots are account-scoped and persisted until a retention policy is chosen.
GET history returns the latest 20; older complete data can still be the comparison
baseline. Provider cursors, leases, grant allocations and account IDs are not
returned in the public DTO. There is no shared cross-account list cache; the
stored 24-hour result is the per-account reusable snapshot.

## SEO and manual acceptance

All five locale routes share visible FAQ content with one FAQPage JSON-LD.
Titles retain the Follower Tracker positioning. Login/cost statements match
actual behavior. No free Offer is emitted for a paid-only tool. HowTo and
Breadcrumb URLs follow the current locale and canonical convention.

No real SocialCrawl request was made during development. Before production,
validate one authorized small public account against actual provider responses,
confirm list coverage, provider credits_used and site ledger debits/refunds.
Check both a baseline and a later eligible snapshot; do not fabricate changes.
Do not publish assurances of historical follow times or guaranteed coverage.
