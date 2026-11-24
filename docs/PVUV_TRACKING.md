# PVUV operations tracking

Site: `scaninsta.com`, site ID `Nii4tPaP`. PVUV and Plausible share existing browser interaction points; their event names differ. Never infer actual payment from a redirect, checkout creation, account balance or subscription activation.

## Browser events

`lib/tracking.ts` mirrors explicitly mapped Plausible events to PVUV independently of whether Plausible loaded. `lib/pvuv/client.ts` buffers events before f.js loads and allowlists properties. Profile, post, story, comment and highlights tools report lookup lifecycle events without usernames, target URLs, emails or returned Instagram data.

| Events | Meaning |
| --- | --- |
| `lookup_submit` | User submitted a tool form; validation may still fail |
| `lookup_started` | Tool API request started |
| `lookup_success` / `lookup_failed` | Tool API result, not merely form submission |
| `lookup_login_required` / `lookup_login_return` | Authentication gate / resumed profile lookup |
| `free_limit_reached` | Free/credit/pass allowance blocks a lookup; inspect error_code |
| `login_click` | Explicit login entry click |
| `login_otp_send` / `login_otp_verify` | Email code request and verification. Each reports `started`, `success`, or `failed` via `outcome`. Failures distinguish a rejected response from a request error. Lookup flows include the tool. Emails and codes are never included. |
| `pricing_view` | Pricing page, including all supported locale prefixes |
| `checkout_click` | Product purchase click |
| `checkout_login_required` | Checkout blocked by authentication |
| `checkout_opened` / `checkout_failed` | Checkout URL returned / creation failed; not a purchase |
| `ui_click` | Explicitly marked navigation/control |

## Identity and server events

After f.js initializes, a signed-in session calls the same-origin authenticated `/api/analytics/identity` endpoint. It resolves the same `app_users.id` used in billing and links it to `_pv_id`. The browser identifies with this internal UUID. `authenticated` means an identified signed-in visitor, deduplicated per visitor/account/UTC day; it is **not a new signup**. `signup` uses the auth provider's real `createdAt`, only for registrations at/after `PVUV_TRACKING_SINCE` and within the ingestion backdate window. Existing users are not backfilled as new registrations. Logout expires `_pv_uid`.

`purchase` is sent only after signed/verified provider processing commits. Dodo uses its authoritative retrieved successful payment, trusted checkout/subscription binding and `total_amount` with ISO currency precision. Dodo `renewal` is distinct from first purchase. Waffo uses a signed `order.completed` receipt with a positive actual charged amount and currency, excluding the restricted Pass test purpose. Status-only subscription activation/renewal is not treated as evidence of money. Waffo renewal/refund event mapping remains pending authoritative provider receipt semantics; refunds are not currently netted out by this integration.

Payment IDs (hashed with provider) deduplicate across webhook redelivery, independently of delivery/event IDs. Browser `Purchase: Complete` remains Plausible-only to avoid double-counting PVUV purchases. PVUV receives actual customer-paid gross amounts in original currency, **not net income**; do not infer fees, exchange rates or actual profits from advertised SKU prices. Check current PVUV currency conversion behavior before comparing non-USD revenue.

Server delivery awaits at most two 1.5-second attempts with the same event ID. Rejected/failed deliveries are logged using only event kind and hashed ID; they never fail fulfillment. This is best-effort delivery, not a durable outbox: after both attempts fail, a provider redelivery or an authorized replay of the verified payment is needed. No historical payment backfill was performed.

## Configuration and exclusions

Production-only server variables: `PVUV_SITE`, ingest-only `PVUV_INGEST_TOKEN`, and `PVUV_TRACKING_SINCE`. Admin/test business events are excluded using `ADMIN_EMAILS`, optional `PVUV_EXCLUDED_EMAILS`, `WAFFO_PASS_TEST_USER_IDS`, and `e2e+`/`test+` email prefixes. The identity endpoint tells the browser to suppress subsequent explicit business events for those accounts. Anonymous automatic pageviews, initial pre-identification events and the SDK's automatically detected form events can still include internal browsing; do not label these all as filtered customer traffic. Unauthenticated QA visits should be kept to local or preview environments.

No additional tables, payment products, prices or entitlement mutations are required. Preview server reporting is disabled. Browser QA on localhost/preview should intercept PVUV reporting or use a separate analytics site; do not send synthetic purchases into production analytics.

## Funnels and interpretation

- Lookup: `lookup_submit → lookup_started → lookup_success`, split by `prop:tool`.
- Checkout: `checkout_click → checkout_opened → purchase` (7-day window).
- Pricing: `pricing_view → checkout_click → checkout_opened → purchase`; replaces the old nonexistent `pricing` event and includes localized pages.
- Signup: `signup → lookup_success → purchase`, reached mode because steps can vary.

Registration and checkout/lookup order can vary; keep these funnels separate rather than forcing every customer through one assumed sequence. New events have no pre-rollout history. Fewer than 20 entrants is insufficient to rank segments; do not report technical missing instrumentation as business dropoff.

## Release checks

Run tests, typecheck and production build. Verify the exact staged/production revision, shared snippet count, localized pricing_view, business event properties and unauthenticated identity rejection. A real new non-test registration and real paid order must be observed before declaring signup-to-revenue attribution accepted. Do not create a purchase or spend money solely for analytics QA without owner authorization. After rollout check `get_tracking_health`, `get_event_inventory` and a real visitor journey. Record pending rare events as awaiting traffic rather than fabricate events to turn health green.
