import { isLookupQuotaWall } from "@/lib/analytics/lookup-quota";

type Props = Record<string, string | number | boolean>;
type Pvuv = ((...args: unknown[]) => void) & { q?: unknown[][] };
declare global { interface Window { pvuv?: Pvuv; } }

let excluded = false;
let experimentProps: Props = {};
export function setPvuvExperiment(experiment: string, variant: string, offer_source = "chatgpt") { experimentProps = { experiment, variant, offer_source }; pvuvCall("set", experimentProps); }
const ALLOWED_PROPS = new Set([
  "tool", "source", "signed_in", "billing_mode", "error_code", "error_category",
  "experiment", "variant", "offer_source", "outcome", "plan", "billing", "provider", "locale", "section", "target", "path",
]);

export function pvuvCall(...args: unknown[]): void {
  if (typeof window === "undefined" || excluded) return;
  try {
    if (!window.pvuv) {
      const queue: Pvuv = (...entry) => { (queue.q ??= []).push(entry); };
      window.pvuv = queue;
    }
    window.pvuv(...args);
  } catch { /* Analytics must never interrupt the product. */ }
}

export function setPvuvExcluded(value: boolean) { excluded = value; }
export function isAnalyticsExcluded(): boolean { return excluded; }

export function trackPvuv(name: string, props?: Props) {
  const safe: Props = { ...experimentProps };
  for (const [key, value] of Object.entries(props ?? {})) {
    if (ALLOWED_PROPS.has(key) && (typeof value !== "string" || value.length <= 128)) safe[key] = value;
  }
  pvuvCall("event", name, safe);
}

export function trackLookupResult(tool: string, result: { ok: boolean; error?: { code: string } }) {
  const code = result.error?.code;
  const error_code = code && /^[A-Z_]{2,64}$/.test(code) ? code : "INTERNAL";
  trackPvuv(result.ok ? "lookup_success" : "lookup_failed", { tool, ...(result.ok ? {} : { error_code }) });
  if (!result.ok && isLookupQuotaWall(error_code)) {
    trackPvuv("free_limit_reached", { tool, error_code });
  }
  if (!result.ok && error_code === "AUTH_REQUIRED") trackPvuv("lookup_login_required", { tool });
}

export const PVUV_EVENT_MAP: Record<string, string> = {
  "UI: Click": "ui_click",
  "Pricing: Click": "checkout_click",
  "Checkout: Login Required": "checkout_login_required",
  "Checkout: Opened": "checkout_opened",
  "Checkout: Failed": "checkout_failed",
  "Auth: Login Click": "login_click",
  "Profile: Submit": "lookup_submit",
  "Profile: Login Required": "lookup_login_required",
  "Profile: Sign-in Shown": "lookup_signin_open",
  "Profile: Sign-in Email Started": "lookup_signin_email_started",
  "Profile: Sign-in Dismissed": "lookup_signin_dismissed",
  "Profile: Login Return": "lookup_login_return",
  "Profile: Request Started": "lookup_started",
  "Profile: Success": "lookup_success",
  "Profile: Failed": "lookup_failed",
  "Profile: Free Limit Reached": "free_limit_reached",
  "Quota: Upgrade Shown": "quota_upgrade_shown",
  "Quota: Upgrade Clicked": "quota_upgrade_clicked",
};
