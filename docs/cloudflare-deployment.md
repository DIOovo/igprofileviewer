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

## Blog content and Site Bridge

Production needs a dedicated D1 database bound as `BLOG_DB`. Its schema lives in `db/blog`. Apply the D1 migrations and verify the import before deploying the first version with this binding. The import inserts missing seed articles and verifies the original content, dates, slugs and metadata. It will stop on any differences and will not overwrite editor changes.

```sh
pnpm exec wrangler d1 migrations apply BLOG_DB --remote --env production
pnpm blog:import --remote --env production
pnpm blog:import --verify-only --remote --env production
```

The blog index, articles and sitemap render dynamically from the same D1 database. The bridge serves article HTML. Site title and description are read-only and continue to come from `lib/site.ts`. Draft, trashed and test posts are never published. A `noindex` article can be opened but is excluded from the sitemap.

For a code-only rollback that preserves the current public articles, generate the snapshot with `pnpm blog:export --remote --env production`, rebuild with that snapshot in `lib/blog/d1-export.ts`, and set `SCANINSTA_BLOG_READ_ONLY_SNAPSHOT=true` on the rollback version. The bridge advertises only reading while using a snapshot. Clear the variable when restoring D1 as the source. The export excludes drafts, trashed articles and tests. D1 stays intact throughout rollback.
