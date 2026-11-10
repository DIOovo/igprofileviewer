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
