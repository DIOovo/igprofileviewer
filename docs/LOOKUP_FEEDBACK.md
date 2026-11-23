# Private lookup feedback

After a free Profile, Story, Highlights, or Post lookup, the user can rate
the experience from 1 to 5 and describe the feature they want in their own words.
Both fields are required. Every valid submission earns the same one-time reward.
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
There is no new database migration.
