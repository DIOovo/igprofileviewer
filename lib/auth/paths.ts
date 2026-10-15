import { defaultLocale, locales, type Locale } from "@/i18n/config";

export type AuthReturnTo =
  | "/"
  | "/account"
  | `/${Exclude<Locale, "en">}/account`;

function supportedLocale(locale: string): Locale {
  return locales.includes(locale as Locale) ? locale as Locale : defaultLocale;
}

export function localizedPath(locale: string, path: string): string {
  const resolvedLocale = supportedLocale(locale);
  if (resolvedLocale === defaultLocale) return path;
  return path === "/" ? `/${resolvedLocale}` : `/${resolvedLocale}${path}`;
}

export function accountPathForLocale(locale: string): AuthReturnTo {
  return localizedPath(locale, "/account") as AuthReturnTo;
}

export function normalizeAuthReturnTo(value: unknown): AuthReturnTo {
  if (value === "/account") return value;
  if (typeof value === "string") {
    const locale = locales.find(
      (candidate) => candidate !== defaultLocale && value === `/${candidate}/account`,
    );
    if (locale) return `/${locale}/account` as AuthReturnTo;
  }
  return "/";
}

export function signInPathForLocale(locale: string): string {
  const returnTo = accountPathForLocale(locale);
  return `${localizedPath(locale, "/auth/sign-in")}?returnTo=${returnTo}`;
}
