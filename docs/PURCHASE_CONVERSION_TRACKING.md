# Purchase conversion tracking

Apply `20261111000000_purchase_conversion_receipts.sql` using the billing runtime
role's owner before deploying this code. If migration and runtime roles differ,
grant only that runtime role SELECT, INSERT, UPDATE on the new table and provide
an account-appropriate RLS policy; do not grant PUBLIC access. Existing billing
RPCs, balances, subscriptions and historical orders are unchanged.

Verified Dodo payment.succeeded (positive payment, trusted checkout, successful
atomic fulfillment) and Waffo order.completed (positive amount, correct signed
store event, existing account and checkout intent) record a receipt. Failed,
unpaid, setup, test and subscription-status-only events do not qualify. This is
one conversion per checkout intent; automatic renewals are not new conversions.
Old orders are not backfilled. Legacy Waffo events missing the external intent
or a positive amount cannot be attributed and are conservatively excluded.

The success page POSTs to an authenticated, same-origin endpoint. Its atomic
account-scoped claim returns only provider / plan / billing; the browser then
uses the existing Plausible tracker. Neither order IDs nor customer identity are
analytics properties. Never infer conversion from a redirect or balance increase.
Webhook recording errors are logged with a fixed message and do not fail payments.

Delivery is **at most once**, not exactly once. Plausible has no documented event
idempotency key. A closed tab, lost permit response, blocked tracker or missing
payment return can undercount. A claimed permit is never automatically released
or resent, because Plausible might already have accepted the event. Database
uniqueness and conditional UPDATE prevent refreshes, concurrent tabs and repeated
webhooks from emitting it twice. This is conversion analytics, not the financial
source of truth. Do not use it to reconcile revenue.

Configure a Custom Event Goal named `Purchase: Complete`, with the same display
name, no filters and no Revenue Tracking. Real payment + webhook + return-page
attribution remains a manual acceptance step; automated tests never pay or send
fake purchase events.

## Internal traffic and the quota funnel

Apply `20261212000000_internal_analytics_accounts.sql` before deployment. Set
`app_users.analytics_internal` for verified staff or test accounts. Their
server-side signup and purchase conversions are excluded. Account and payment
records stay available for reconciliation.

Open `https://scaninsta.com/?internal=1` in each test browser before clicking
through the site. This sets a 30-day first-party cookie and stops Plausible and
PVUV from loading in that browser. Open `/?internal=0` to restore tracking.
Use data from the release onward for comparisons.

The PVUV conversion path uses `signup`, `free_limit_reached`,
`quota_upgrade_clicked`, and `purchase`. The quota event includes the tool
and error code so daily allowances and site-wide caps can be separated.
The upgrade event fires only on the quota notice link. Purchases come from
verified payment fulfillment. The Plausible upgrade event is
`Quota: Upgrade Clicked` and its purchase event remains `Purchase: Complete`.
