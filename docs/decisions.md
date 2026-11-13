# Operations decisions

## D1 · 2026-11-13 · Complete PVUV business tracking before interpreting conversion

- Decision: owner, original request: “那你给我做吧”. Implements the proposed first four tracking priorities: business events, identity, verified server payments, event plan and funnels.
- Evidence: PVUV 30-day inventory had only automatic form/exit/outbound events and zero server events. The saved pricing funnel depended on a never-received `pricing` event; 14 clean entrants with zero second-step events cannot establish actual purchase abandonment. Existing business events were sent to Plausible only.
- Change: mirror existing safe business events; add other viewer-tool results; link authenticated internal billing IDs; send verified gross payments with payment-ID deduplication and Dodo renewals; configure ingest-only production credentials and event/funnel definitions. Keep first-visit attribution with the existing PVUV SDK. No prices, products, budgets or billing entitlements changed.
- Validation: tests, typecheck, production build and browser interception checks; see docs/PVUV_TRACKING.md for counting and delivery limits. A version endpoint identifies the release.
- Follow-up: after deployment, verify real registrations, real paid customer events and their visitor journeys. Read tracking health after genuine traffic arrives. Rare/never-fired events are pending acceptance, not proof of a funnel drop. This decision grants no autonomous refunds, advertising spend, price changes or customer-data deletion.
