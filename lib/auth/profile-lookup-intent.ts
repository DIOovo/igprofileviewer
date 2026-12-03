import { locales } from "@/i18n/config";
import { normalizeInstagramUsername } from "@/lib/profile/username";

const KEY = "profile-lookup-intent";
const MAX_AGE_MS = 30 * 60 * 1000;

// Same-tab OTP flow: keep the target out of redirect URLs and analytics.
export function saveProfileLookupIntent(username: string, locale: string): boolean {
  if (!normalizeInstagramUsername(username) || !locales.some((value) => value === locale)) return false;
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ username, locale, createdAt: Date.now() }));
    return true;
  } catch {
    return false;
  }
}

export function consumeProfileLookupIntent(locale: string): string | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    sessionStorage.removeItem(KEY); // Consume before state updates / Strict Mode reruns.
    const intent = JSON.parse(raw);
    if (intent?.locale !== locale || typeof intent.createdAt !== "number"
      || Date.now() - intent.createdAt > MAX_AGE_MS || intent.createdAt > Date.now()) return null;
    return normalizeInstagramUsername(intent.username);
  } catch {
    return null;
  }
}

export function clearProfileLookupIntent(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // The page can still close the dialog when storage is unavailable.
  }
}
