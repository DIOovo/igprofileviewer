# ChatGPT and Safari daily three-query offer

User-approved scope: anonymous visitors arriving from ChatGPT or using Safari receive three daily free queries shared across Profile, Story, Highlights list and Highlight detail. Other tools and paid credit/pass pricing are unchanged.

## Eligibility and limits

Middleware recognizes exact HTTPS referrers `chatgpt.com` or `chat.openai.com`, or `utm_source=chatgpt.com` / `chatgpt`. Safari is detected by its Version/Safari User-Agent tokens, excluding Chrome/Firefox/Edge/Opera iOS and other known browser tokens. ChatGPT takes priority when both signals apply on first enrollment. Existing enrollment always wins, so the two cohorts share one allowance. Version 2 signed cookies carry the acquisition cohort; version 1 ChatGPT cookies remain valid. These are attribution signals, not cryptographic proof of a referring service. Non-Safari visitors with missing/stripped ChatGPT source information are not eligible. Middleware issues a signed HttpOnly, SameSite=Lax cookie, Secure on HTTPS, with a 30-day lifetime. Navigation and later return visits retain enrollment; a valid cookie is not renewed or reissued just because the URL tag repeats.

The server requires `CHATGPT_FREE_EXPERIMENT_ENABLED=true` and `CHATGPT_OFFER_SECRET` (at least 32 characters). Disabling the switch immediately invalidates offers without touching paid balances. The status endpoint is private/no-store. A lightweight eligibility response verifies only the signed grant; a separate quota read updates the count, so cold Redis connections cannot send eligible visitors back through the baseline login flow. Public or cached page HTML does not encode eligibility.

A single Redis EVAL atomically checks and increments both a browser enrollment counter and an IP hash counter. All four query operations share these counters, with a maximum of three each UTC day, resetting at 00:00 UTC (08:00 Asia/Shanghai). Switching tools, signing in, or changing the browser cookie on the same IP cannot produce another three-query allowance. Anonymous quotas are browser/network based rather than a guaranteed unique-person count; shared networks share the IP cap.

Each profile/story request, Highlights list and opened Highlight is one query, including cache hits and business results such as a private account or no active stories. Invalid input or failed human verification does not consume quota. A global free-provider-budget refusal releases the reservation; thrown service exceptions also release it. Release is idempotent using a request marker. Existing free provider call budget (100/day), base rate limits and Turnstile verification remain enforced. The fourth query receives HTTP 429 with no provider call or credit/pass reservation. Explicitly selecting Credits/Pass still follows existing signed-in paid rules; there is no automatic charge after the offer is exhausted.

## Measurement

Experiment: `chatgpt_daily_three_v1`, variant `three_free`; `offer_source` distinguishes `chatgpt` and `safari`. The same welcome-gift copy is used for both cohorts. The offer is translated in all five supported locales. Browser exposure is sent once per UTC day and persisted experiment properties label subsequent client events. Server `gpt_free_query` records returned success/business-error results with experiment, variant, tool and outcome; it carries no username or IP. No claim is made that exposure constitutes payment. Saved PVUV funnel `dtGxKyqc` measures exposure → server-confirmed successful query within one day. Existing signup and verified purchase events support later analysis.

This is a source-cohort rollout, not randomized A/B allocation. Compare query success per eligible visitor within each acquisition cohort against the previous period while checking source mix, sample size, provider cost, signups and purchases. A causal uplift cannot be concluded from a before/after change alone.

## Validation

- Full test suite passes; optional live Redis integration separately passed.
- Redis integration: 12 simultaneous requests allow exactly three; a new enrollment cannot bypass the exhausted IP cap; release is idempotent; next UTC day restores three. Only isolated random QA keys are used and removed afterward.
- Route tests exercise Profile, Story, Highlights list/detail without login, paid reservation or invented account IDs; shared fourth-query rejection; baseline login rules; verification and provider budgets.
- Typecheck and production build pass; lint has only four existing Footer image warnings.
- Browser smoke check verifies signed enrollment, remaining quota, persistence across tools and rejection of an invalid verification token without spending quota. No real SocialCrawl lookup is submitted during QA.
