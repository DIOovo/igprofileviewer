import "server-only";
import { createHmac } from "node:crypto";
import { isIP } from "node:net";

export const CHROME_PROFILE_DAILY_LIMIT = 1;
export const CHROME_PROFILE_PROVIDER_DAILY_LIMIT = 20;
const CHROME_PROFILE_COUNTRIES = new Set(["US", "DE", "BR"]);

export function getChromeProfileOffer(request: Request) {
  if (process.env.CHATGPT_FREE_EXPERIMENT_ENABLED !== "true"
    || process.env.CHROME_FREE_PROFILE_ENABLED === "false"
    || process.env.PROFILE_LOOKUP_ENABLED !== "true") return null;

  const country = request.headers.get("x-vercel-ip-country");
  if (!country || !CHROME_PROFILE_COUNTRIES.has(country)) return null;

  const userAgent = request.headers.get("user-agent") ?? "";
  if (!/\b(?:Chrome|CriOS)\/\d/.test(userAgent)
    || /\b(?:Edg\w*|OPR|OPiOS|SamsungBrowser|DuckDuckGo|Ddg|GSA|Vivaldi|HeadlessChrome)\//i.test(userAgent)) return null;

  const ip = request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
  const secret = process.env.ENTITLEMENT_HASH_SECRET?.trim() || process.env.TURNSTILE_SECRET_KEY;
  if (!ip || !isIP(ip) || !secret) return null;

  const ipHash = createHmac("sha256", secret).update(ip).digest("hex");
  return { ipHash, visitorKey: `chrome:${ipHash}` };
}
