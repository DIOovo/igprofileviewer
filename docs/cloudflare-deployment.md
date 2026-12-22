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

The GitHub Actions workflow in `.github/workflows/scaninsta-schedules.yml` calls the production Worker daily at 01:00 UTC for profile monitoring and 03:17 UTC for yearly subscription credit grants. The repository's `SCANINSTA_CRON_SECRET` must match the Worker's `CRON_SECRET`. Update both settings when rotating the credential.

Cloudflare's account has no available Workers Free cron trigger slots. The schedules run from the GitHub default branch. GitHub can deactivate scheduled workflows in public repositories after 60 days without repository activity. Check the workflow's status after extended inactivity.
