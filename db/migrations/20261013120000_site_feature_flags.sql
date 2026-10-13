-- Site-wide feature flags for dynamic configuration without redeployment.
-- Currently controls: free_tier_enabled (global free tier on/off switch).
--
-- Security:
--   - Read-only access for application runtime.
--   - No public access; only trusted server-side code can read.
--   - Manual updates by database admin only.
--
-- Usage:
--   SELECT enabled FROM public.site_feature_flags WHERE key = 'free_tier_enabled';
--
-- Toggle free tier off:
--   UPDATE public.site_feature_flags SET enabled = false WHERE key = 'free_tier_enabled';
--
-- Toggle free tier on:
--   UPDATE public.site_feature_flags SET enabled = true WHERE key = 'free_tier_enabled';

BEGIN;

-- Create table if not exists (idempotent).
CREATE TABLE IF NOT EXISTS public.site_feature_flags (
  key text PRIMARY KEY,
  enabled boolean NOT NULL,
  description text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Insert default flag if not exists (idempotent, does not overwrite existing value).
INSERT INTO public.site_feature_flags (key, enabled, description)
VALUES ('free_tier_enabled', true, 'Global switch for free tier access. When false, all free queries are blocked.')
ON CONFLICT (key) DO NOTHING;

-- Revoke all public access.
REVOKE ALL ON public.site_feature_flags FROM public;

-- Grant read-only to application role (neondb_owner already has full access).
-- Application runtime uses neondb_owner via pooled connection, so no additional grants needed.
-- If a separate application role exists, grant SELECT here:
-- GRANT SELECT ON public.site_feature_flags TO <app_role>;

COMMIT;
