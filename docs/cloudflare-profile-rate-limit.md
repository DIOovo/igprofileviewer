# Cloudflare perimeter protection for Profile lookup

Status: **REQUIRED — NOT VERIFIED IN THE CLOUDFLARE DASHBOARD**

The public DNS and HTTP response currently show that `scaninsta.com` is proxied
through Cloudflare. The repository does not contain a Cloudflare ruleset or API
credentials, so the account-level Rate Limiting rule must be created and
verified separately.

## Proposed rule

- Product: Security → WAF → Rate limiting rules
- Name: `Profile lookup perimeter rate limit`
- Match expression:

  ```text
  (http.host eq "scaninsta.com" and
   http.request.uri.path eq "/api/profile" and
   http.request.method eq "POST")
  ```

- Counting characteristic: IP with NAT support where the current plan exposes
  it; otherwise source IP.
- Initial threshold: 10 requests per 60 seconds.
- Mitigation timeout: 10 minutes.
- Action: Block. Start in log/preview mode if the current plan supports it,
  inspect legitimate paid-user traffic, and then enable the terminating action.

This rule limits bursts reaching the application. It does not implement the
Free product allowance. The Redis Lua counter remains the authoritative
per-IP, three-lookups-per-UTC-day entitlement check.

## Dashboard verification

After creating the rule:

1. Confirm only `POST /api/profile` increments the counter.
2. Confirm normal page loads and `/api/turnstile/config` are unaffected.
3. Send requests above the threshold from a test IP and confirm Cloudflare
   blocks them before they reach Vercel logs.
4. Confirm the application still returns `FREE_DAILY_LIMIT_REACHED` on the
   fourth verified Free lookup when the burst threshold is not exceeded.
