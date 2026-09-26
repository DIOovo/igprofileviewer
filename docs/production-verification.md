# Production verification checklist

## Development

- Set `ENABLE_MOCK=1` only for local UI development.
- Leave real SocialCrawl and Turnstile credentials out of committed files.
- Confirm every browser lookup, including local mock data, requires a fresh Turnstile token.

## Preview

- Set `SOCIALCRAWL_API_KEY`, `UPSTASH_REDIS_REST_URL`, and `UPSTASH_REDIS_REST_TOKEN`.
- Create a Cloudflare Turnstile widget for the preview hostname.
- Set `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY`.
- Confirm a missing, invalid, expired, reused, or wrong-action token is rejected before any SocialCrawl request.
- Confirm a valid token allows one public profile lookup.
- Confirm the browser request is `POST /api/profile` and the token never appears in a URL.

## Production

- Create or update the Turnstile widget with every production hostname.
- Set all five production secrets and variables in the hosting environment.
- Keep `ENABLE_MOCK` unset.
- Run a public, private, missing, and repeated public profile smoke test.
- Check server logs for endpoint, latency, HTTP status, provider request ID, cached status, credit usage, remaining credits, normalized error code, retry count, and cache event.
- Confirm logs do not contain the Instagram username, Turnstile token, API keys, or raw provider response body.
- Confirm a repeated successful lookup within 24 hours is served from the rolling cache.
