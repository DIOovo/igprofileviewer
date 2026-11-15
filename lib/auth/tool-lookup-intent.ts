import { locales } from "@/i18n/config";
import { normalizeInstagramUsername } from "@/lib/profile/username";
export type LookupTool = "story" | "highlights";
const MAX_AGE = 30 * 60 * 1000;
const key = (tool: LookupTool, locale: string) => `scaninsta:lookup:${tool}:${locale}`;
// Same-tab draft only: targets never go in redirect URLs or analytics.
export function saveToolLookupIntent(tool: LookupTool, locale: string, value: string) {
  if (!locales.some(l => l === locale)) return false;
  try {
    const username = normalizeInstagramUsername(value);
    if (!username) { sessionStorage.removeItem(key(tool, locale)); return false; }
    sessionStorage.setItem(key(tool, locale), JSON.stringify({ username, createdAt: Date.now() }));
    return true;
  } catch { return false; }
}
export function consumeToolLookupIntent(tool: LookupTool, locale: string) {
  try {
    const raw = sessionStorage.getItem(key(tool, locale));
    if (!raw) return null;
    sessionStorage.removeItem(key(tool, locale));
    const draft = JSON.parse(raw);
    if (!Number.isFinite(draft.createdAt) || Date.now() - draft.createdAt >= MAX_AGE || draft.createdAt > Date.now()) return null;
    return normalizeInstagramUsername(draft.username);
  } catch { return null; }
}
