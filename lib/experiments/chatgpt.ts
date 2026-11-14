// Web Crypto keeps the signed enrollment compatible with Edge middleware and Node routes.
export const CHATGPT_EXPERIMENT = "chatgpt_daily_three_v1";
export const CHATGPT_COOKIE = "scaninsta_gpt_offer";
export const CHATGPT_DAILY_LIMIT = 3;
export const CHATGPT_MAX_AGE = 30 * 86400;
export const CHATGPT_LIMIT_MESSAGE = "You've used today's 3 welcome free queries across Profile, Story and Highlights. Resets at 00:00 UTC. Sign in and choose Credits to continue.";
function key() {
  const value = (process.env.CHATGPT_OFFER_SECRET ?? process.env.ENTITLEMENT_HASH_SECRET)?.trim();
  return process.env.CHATGPT_FREE_EXPERIMENT_ENABLED === "true" && value && value.length >= 32 ? value : null;
}
export function isChatgptArrival(url: string, referrer: string | null) {
  const source = new URL(url).searchParams.get("utm_source")?.toLowerCase();
  if (source === "chatgpt.com" || source === "chatgpt") return true;
  try {
    const ref = new URL(referrer ?? "");
    return ref.protocol === "https:" && ["chatgpt.com", "chat.openai.com"].includes(ref.hostname);
  } catch { return false; }
}
async function hmac(payload: string, secret: string) {
  const encoder = new TextEncoder();
  const k = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const bytes = new Uint8Array(await crypto.subtle.sign("HMAC", k, encoder.encode(payload)));
  return Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
}
export function isSafariArrival(userAgent: string | null) {
  const ua = userAgent ?? "";
  return /Version\/[\d.]+/.test(ua) && /Safari\/[\d.]+/.test(ua)
    && !/(Chrome|Chromium|CriOS|FxiOS|Firefox|Edg[a-z]*|OPR|OPiOS|OPT|SamsungBrowser|DuckDuckGo|Ddg|GSA)\//i.test(ua);
}
export async function createChatgptGrant(now = Date.now(), source: "chatgpt" | "safari" = "chatgpt") {
  const secret = key(); if (!secret) return null;
  const payload = `v2.${crypto.randomUUID()}.${Math.floor(now / 1000) + CHATGPT_MAX_AGE}.${source}`;
  return `${payload}.${await hmac(payload, secret)}`;
}
export async function verifyChatgptGrant(value: string | undefined, now = Date.now()) {
  const secret = key();
  if (!secret || !value || value.length > 200) return null;
  const match = /^v[12]\.([a-f0-9-]{36})\.(\d{10})\.(?:(chatgpt|safari)\.)?([a-f0-9]{64})$/.exec(value);
  if (!match || Number(match[2]) <= now / 1000 || Number(match[2]) > now / 1000 + CHATGPT_MAX_AGE + 60) return null;
  const expected = await hmac(value.slice(0, value.lastIndexOf(".")), secret);
  let diff = 0; for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ match[4].charCodeAt(i);
  return diff === 0 ? match[1] : null;
}
export function requestChatgptGrant(request: Request) {
  const cookie = request.headers.get("cookie")?.split(";").map(x => x.trim()).find(x => x.startsWith(CHATGPT_COOKIE + "="))?.slice(CHATGPT_COOKIE.length + 1);
  return verifyChatgptGrant(cookie);
}

export async function requestOfferSource(request: Request) {
  if (!await requestChatgptGrant(request)) return null;
  const cookie = request.headers.get("cookie")?.split(";").map(x => x.trim()).find(x => x.startsWith(CHATGPT_COOKIE + "="))?.slice(CHATGPT_COOKIE.length + 1);
  return cookie?.startsWith("v2.") && cookie.split(".")[3] === "safari" ? "safari" : "chatgpt";
}
