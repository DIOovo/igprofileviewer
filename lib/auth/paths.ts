import { defaultLocale, locales, type Locale } from "@/i18n/config";

export const PROFILE_MONITOR_ADMIN_PATH = "/internal/profile-monitor";
const PROFILE_MONITOR_SETUP_PATH = "/internal/profile-monitor/setup";

export type AuthReturnTo =
  | ToolReturnTo
  | "/"
  | "/#search"
  | `/${Exclude<Locale, "en">}#search`
  | "/account"
  | typeof PROFILE_MONITOR_ADMIN_PATH
  | `${typeof PROFILE_MONITOR_SETUP_PATH}?lang=${Locale}`
  | "/account#feature-suggestions"
  | `/${Exclude<Locale, "en">}/account#feature-suggestions`
  | "/comment-viewer"
  | "/tagged-viewer"
  | "/follower-tracker"
  | `/${Exclude<Locale, "en">}/follower-tracker`
  | `/${Exclude<Locale, "en">}/account`
  | `/${Exclude<Locale, "en">}/comment-viewer`
  | "/billing/checkout/resume"
  | `/${Exclude<Locale, "en">}/billing/checkout/resume`;

export type ToolReturnTo =
  | "/"
  | "/post-viewer"
  | "/highlights-viewer"
  | "/anonymous-story-viewer"
  | `/${Exclude<Locale, "en">}`
  | `/${Exclude<Locale, "en">}/post-viewer`
  | `/${Exclude<Locale, "en">}/highlights-viewer`
  | `/${Exclude<Locale, "en">}/anonymous-story-viewer`;

const TOOL_PATHS = ["/", "/post-viewer", "/highlights-viewer", "/anonymous-story-viewer"] as const;

function supportedLocale(locale: string): Locale {
  return locales.includes(locale as Locale) ? locale as Locale : defaultLocale;
}

export function localizedPath(locale: string, path: string): string {
  const resolvedLocale = supportedLocale(locale);
  if (resolvedLocale === defaultLocale) return path;
  return path === "/" ? `/${resolvedLocale}` : `/${resolvedLocale}${path}`;
}

export function profileMonitorSetupPath(locale: string): AuthReturnTo {
  return `${PROFILE_MONITOR_SETUP_PATH}?lang=${supportedLocale(locale)}`;
}

export function profileMonitorSignInPath(locale: string): string {
  return `${localizedPath(locale, "/auth/sign-in")}?returnTo=${encodeURIComponent(profileMonitorSetupPath(locale))}`;
}

export function accountPathForLocale(locale: string): AuthReturnTo {
  return localizedPath(locale, "/account") as AuthReturnTo;
}

export function checkoutResumePathForLocale(locale: string): AuthReturnTo {
  return localizedPath(locale, "/billing/checkout/resume") as AuthReturnTo;
}

export function normalizeToolReturnTo(value: unknown, fallbackLocale: string = defaultLocale): ToolReturnTo {
  const fallback = localizedPath(fallbackLocale, "/") as ToolReturnTo;
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) {
    return fallback;
  }
  for (const locale of locales) {
    for (const path of TOOL_PATHS) {
      if (value === localizedPath(locale, path)) return value as ToolReturnTo;
    }
  }
  return fallback;
}

export function localeForPath(path: string): Locale {
  const locale = locales.find(
    (candidate) => candidate !== defaultLocale && (path === `/${candidate}` || path.startsWith(`/${candidate}/`)),
  );
  return locale ?? defaultLocale;
}

export function normalizeAuthReturnTo(value: unknown): AuthReturnTo {
  // Preserve exact tool destinations without allowing arbitrary redirects.
  if (locales.some(locale => TOOL_PATHS.some(path => value === localizedPath(locale, path)))) return value as AuthReturnTo;
  // The search and feature suggestion sections are exact sign-in destinations.
  if (locales.some((locale) =>
    value === `${localizedPath(locale, "/")}#search`
    || value === localizedPath(locale, "/account#feature-suggestions"),
  )) {
    return value as AuthReturnTo;
  }
  if (value === "/account" || value === PROFILE_MONITOR_ADMIN_PATH) return value;
  if (locales.some((locale) => value === profileMonitorSetupPath(locale))) return value as AuthReturnTo;
  if (value === "/comment-viewer" || value === "/tagged-viewer") return value;
  if (value === "/follower-tracker") return value;
  if (value === "/billing/checkout/resume") return value;
  if (typeof value === "string") {
    const locale = locales.find((candidate) => candidate !== defaultLocale && (
      value === `/${candidate}/account`
      || value === `/${candidate}/comment-viewer`
      || value === `/${candidate}/follower-tracker`
      || value === `/${candidate}/billing/checkout/resume`
    ));
    if (locale) return value as AuthReturnTo;
  }
  return "/";
}

export function authCompletionPath(returnTo: AuthReturnTo): string {
  return returnTo === "/" ? "/auth/complete" : `/auth/complete?returnTo=${encodeURIComponent(returnTo)}`;
}

export function lookupToolForAuthReturnTo(path: AuthReturnTo) {
  if (path.endsWith("#search")) return "profile";
  if (path.endsWith("/post-viewer")) return "post";
  if (path.endsWith("/anonymous-story-viewer")) return "story";
  if (path.endsWith("/highlights-viewer")) return "highlights";
  if (path.endsWith("/comment-viewer")) return "comment";
  if (path.endsWith("/follower-tracker")) return "follower_tracker";
  return null;
}

export function signInPathForLocale(locale: string): string {
  const returnTo = accountPathForLocale(locale);
  return `${localizedPath(locale, "/auth/sign-in")}?returnTo=${returnTo}`;
}
