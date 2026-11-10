# Dodo billing integration

New checkout sessions use `BILLING_PROVIDER=dodo` or `waffo`. Missing configuration
defaults to Waffo; unknown values fail closed. This switch never disables either
provider's webhook. A Dodo failure never creates a Waffo session automatically.

## Configuration

Keep real credentials in `.env.local` or Vercel server-side environment variables.
Never prefix these with `NEXT_PUBLIC_` or commit their values.

- `BILLING_PROVIDER`: `dodo` or `waffo`.
- `DODO_PAYMENTS_ENVIRONMENT`: explicitly `test_mode` or `live_mode`.
- `DODO_PAYMENTS_API_KEY`: API key for that environment. Checkout creation requires
  write access; fulfillment reads Payments and Subscriptions. Product inspection
  requires Products read access.
- `DODO_PAYMENTS_WEBHOOK_KEY`: endpoint signing secret, including its original prefix.
- `DODO_PAYMENTS_BUSINESS_ID`: expected business in signed webhook payloads.
- `APP_URL`: trusted application origin, e.g. `https://scaninsta.com`.
- `DODO_PRODUCT_PLUS_MONTHLY`, `DODO_PRODUCT_PLUS_YEARLY`.
- `DODO_PRODUCT_PRO_MONTHLY`, `DODO_PRODUCT_PRO_YEARLY`.
- `DODO_PRODUCT_TEAM_MONTHLY`, `DODO_PRODUCT_TEAM_YEARLY`.
- `DODO_PRODUCT_CREDITS_1000`, `DODO_PRODUCT_CREDITS_2500`.

All eight Dodo IDs must belong to the same environment/business. Keep the existing
Waffo configuration for historical renewals and switching new sales back.
Dodo does not offer One-Time Pass; the Dodo checkout path rejects `pass_1`.
Existing Pass balances, welcome grants, use, and Waffo webhooks are unchanged.

## Prices and adaptive currency

USD base prices remain 9/90, 29/290, 79/790 for monthly/yearly subscriptions;
packs remain USD 9/19 for 1,000/2,500 Credits. Enable adaptive currency in Dodo.
The Dodo request deliberately omits `billing_currency`; the provider determines
the final currency from checkout billing information. The site shows USD base
prices and a translated notice about final currency/amount/taxes. It hides the
Pricing currency selector in Dodo mode. It does not present Waffo's fixed EUR
prices as Dodo quotes. Switching back restores the original Waffo cookie/geo
currency behavior and fixed EUR amounts.

Check tax-inclusive/exclusive settings and total subscription duration in Dodo.
The current catalog was read with tax-exclusive prices and 20-year subscription
terms; a one-month payment frequency is distinct from the total term.

## Database migration (manual production action)

Review and apply `db/migrations/20261110000000_dodo_billing.sql` after the existing
billing migrations. Take a backup and test on an isolated environment first.
It adds two tables and one SECURITY INVOKER RPC; expands the webhook provider
constraint to Waffo/Dodo; never deletes historical orders, grants or entitlements.
Do not replace or reapply historical migrations on production.

New tables:

- `dodo_checkout_intents`: authenticated account, UUID purchase intent, SKU,
  trusted product ID, requested currency, session URL/ID. No payment credentials.
- `dodo_payment_fulfillments`: unique paid payment ID, account/intent and optional
  subscription ID. It is committed in the same transaction as the credit grant.

Apply as the same owner/runtime role used for existing billing migrations. If the
runtime role differs, the migration owner must grant that specific trusted role
SELECT/INSERT/UPDATE on `dodo_checkout_intents`, SELECT/INSERT on
`dodo_payment_fulfillments`, and EXECUTE on:

```sql
public.process_dodo_webhook_event(
  text,text,uuid,uuid,text,text,text,timestamptz,timestamptz,text
)
```

Existing grants on `billing_webhook_events`, its identity sequence and dependent
credit/entitlement functions must remain available. Do not grant PUBLIC, anonymous,
or browser-facing roles access. The new function revokes PUBLIC EXECUTE, sets
`search_path=public,pg_temp`, uses parameterized inputs, and is not SECURITY DEFINER.
No migration is applied automatically by the application.

## Checkout retry behavior

The installed official SDK has a generic `idempotencyKey` option, but its checkout
client does not configure an idempotency HTTP header. The integration therefore
uses a persistent database intent, unique per account/UUID, and disables SDK
automatic retries (`maxRetries: 0`). Concurrent/repeated requests reuse a saved
session. Changed SKU/currency/product under the same intent is rejected.

If a creation times out, or the process dies before persisting the session, the
intent stays claimed and returns `CHECKOUT_PENDING` on retry. It never silently
issues another provider POST. Before retrying with a new intent, reconcile the
uncertain session in Dodo. Expired links require a new deliberate purchase intent.
This conservative recovery path is intentional; no automatic lease takeover.

## Webhook setup

Manually register `https://scaninsta.com/api/billing/webhook/dodo` in the matching
Dodo environment. Configure `payment.succeeded` plus subscription lifecycle events
(`subscription.active`, `updated`, `renewed`, `past_due`, `on_hold`, `paused`,
`cancelled`, `expired`, `failed`). Failure/processing/cancelled payment events can
also be sent; they never issue Credits.

The official SDK verifies raw-body Standard Webhooks signatures and timestamp
before any fulfillment. Business ID must match. Fulfillment retrieves authoritative
payment/subscription data through Dodo's API, validates product/identity, and binds
the first payment to our stored checkout session. Renewals require a previously
fulfilled subscription for the same account and intent. Metadata by itself does
not authorize fulfillment, including metadata passed through static payment links.

Only `payment.succeeded` with a real paid service period grants subscription
Credits. `subscription.active` alone does not prove a charge. Duplicate event IDs,
different events for one payment, and concurrent deliveries cannot grant twice.
Any grant failure rolls back event/payment claims and returns 500 for retry.
Different subscription event types update status from the current API state;
they never mint Credits. Past-due grace periods retain current paid access.

Yearly subscriptions grant one month initially; the existing daily
`/api/cron/yearly-credit-grants` scheduler grants later monthly slices, using
`dodo:<subscription_id>:<UTC slice date>` so the initial webhook and Cron dedupe.
Team Yearly grants 8,000 Credits per monthly slice, not 96,000 upfront.
References are namespaced to avoid collisions with Waffo IDs.

The return page polls `/api/billing/dodo/status?intentId=...`, which uses the
authenticated account and persisted atomic fulfillment. A success query string,
another order, or an increased account balance cannot confirm this purchase.
The page cannot grant Credits. It remains pending if confirmation is delayed.

Refunds/disputes currently do not automatically revoke Credits, consistent with
the existing Waffo implementation. Handle these in the provider dashboard and
support process. There is no new customer-portal/plan-change UI in this change;
prorated plan-change payments are rejected rather than guessing credit rights.

## Validation and rollout

1. Obtain Dodo approval for the actual ScanInsta business model.
2. Configure a separate test-mode key, product set, webhook and database.
3. Apply the new migration to that isolated database; verify runtime permissions.
4. Test both credit packs, monthly subscription, annual first-month grant,
   renewal, cancellation, failure, delayed/repeated webhooks and signed payloads.
5. Verify adaptive currency and final taxes on actual checkout screens.
6. After approval, review/apply the production migration. First deploy the new
   code with `BILLING_PROVIDER=waffo` so the new Dodo webhook route is available.
   Register that live endpoint, configure its matching signing key and the Live
   product/API/business variables, then switch `BILLING_PROVIDER=dodo` and deploy
   only when authorized. Real-payment acceptance is a separate authorized step.
7. Keep Waffo webhooks active for existing Waffo subscriptions. The switch affects
   new sales only; it does not migrate payment mandates or cancel subscriptions.

One entitlement row currently exists per account. Users must not be migrated by
creating overlapping paid subscriptions across both providers; resolve any such
case before directing existing subscribers to a new subscription checkout.

Local SQL verification: `bash scripts/verify-dodo-postgres.sh`. Uses an isolated
local PostgreSQL cluster or disposable Docker PostgreSQL 18; never reads database
credentials or connects to Neon. It applies all historical migrations, verifies
rollback/retry, pack/month/year grants, scheduler dedupe, permissions and concurrent
duplicates. Logs are retained under `/tmp` for review; the test server/container
is stopped on exit.

No live Checkout POST, real payment, production migration or deployment is part
of local implementation validation.

Official references: [Checkout](https://docs.dodopayments.com/developer-resources/checkout-session),
[Webhooks](https://docs.dodopayments.com/developer-resources/webhooks),
[Subscriptions](https://docs.dodopayments.com/developer-resources/subscription-integration-guide).
