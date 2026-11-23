# Private lookup feedback

After a free Profile, Story, Highlights, or Post lookup, users can rate the
experience from 1 to 5. Every valid submission earns the same one-time reward.
It adds one lookup in Free mode
until 00:00 UTC, shared across the tools available to that user. Signed-in
accounts and eligible ChatGPT or Safari guest browsers can each claim once.
The guest reward has a separate one-per-network daily cap. The ordinary
quotas, verification, and free provider budget still apply.

The server verifies the lookup using the existing usage ledger. Redis saves
the private response and grants the bonus in one operation. Comments are
restricted to the private inbox. No feedback is published or sent to an
analytics service.

To enable the feature, set `LOOKUP_FEEDBACK_ENABLED=true`. Verified users on
the existing `ADMIN_EMAILS` allowlist can open `/internal/lookup-feedback`.
Set `LOOKUP_FEEDBACK_ADMIN_EMAILS` to a comma-separated list of additional
verified accounts for this inbox. The page returns 404 for
other sessions. It shows the rating distribution in the latest 200 of up to
500 retained responses, together with individual comments.
With feature suggestions enabled, a rating is enough to claim the lookup.
Users with a verified account can also submit an optional suggestion about
what they want to do and what gets in their way. Review these suggestions in
the same inbox. The approval button immediately grants seven days of Plus
and 233 credits, expiring together. The user sees the decision in My Account,
and any current subscription takes precedence over the gift plan.

Before enabling feature suggestions, apply
`db/migrations/20261123000000_feature_proposal_rewards.sql` using the direct
database connection with the application table owner role. Keep
`LOOKUP_FEEDBACK_ENABLED=true`, set
`NEXT_PUBLIC_LOOKUP_FEATURE_PROPOSALS_ENABLED=true` and rebuild the app.
With only the original survey enabled, the original required comment
continues to apply.
