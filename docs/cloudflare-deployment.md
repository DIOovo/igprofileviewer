# Cloudflare deployment

Production uses the `scaninsta` Worker and the `scaninsta.com/*` route. The proxied apex A record uses Cloudflare's reserved placeholder address `192.0.2.0`. The Worker serves the application and static assets directly.

## Deploy

1. Install dependencies with `pnpm install --frozen-lockfile`.
2. Set the production `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and `NEXT_PUBLIC_LOOKUP_FEATURE_PROPOSALS_ENABLED` in the build environment. Manage server credentials in the production Worker's Secrets.
3. Run `pnpm cf:build`.
4. Run `pnpm exec wrangler deploy --env production --var "SCANINSTA_RELEASE_SHA:$(git rev-parse HEAD)"`.
5. Check `https://scaninsta.com/api/version` for the release SHA and `https://scaninsta.com/api/turnstile/config` for HTTP 200.

The preview Worker uses `cf-preview.scaninsta.com` and sets `X-Robots-Tag: noindex, nofollow`. Deploy the preview with `pnpm exec wrangler deploy --env=""`.

## Scheduled jobs

Cloudflare Cron Triggers in `wrangler.jsonc` run the production Worker's profile monitoring at 01:00 UTC and yearly subscription credit grants at 03:17 UTC. The Worker dispatches these jobs internally using its `CRON_SECRET` binding.

The preview Worker has no Cron Triggers. Do not enable another scheduler for the production jobs.
