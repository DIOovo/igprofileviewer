import { isIP } from "node:net";

const CRON_PATHS = new Map([
  ["0 1 * * *", "/api/cron/profile-monitor"],
  ["17 3 * * *", "/api/cron/yearly-credit-grants"],
]);

function withVisitorHeaders(request) {
  const headers = new Headers(request.headers);
  const ip = headers.get("cf-connecting-ip");
  const country = request.cf?.country;

  // Repopulate the trusted edge headers already used by the Next.js routes.
  for (const name of ["x-vercel-forwarded-for", "x-forwarded-for", "x-real-ip", "x-vercel-ip-country"]) {
    headers.delete(name);
  }
  if (ip && isIP(ip)) headers.set("x-vercel-forwarded-for", ip);
  if (typeof country === "string" && /^[A-Z]{2}$/.test(country)) {
    headers.set("x-vercel-ip-country", country);
  }

  return new Request(request, { headers });
}

export function createWorker(nextWorker) {
  return {
    async fetch(request, env, context) {
      const response = await nextWorker.fetch(withVisitorHeaders(request), env, context);
      if (env.SCANINSTA_DEPLOYMENT_ENV !== "preview") return response;

      const headers = new Headers(response.headers);
      headers.set("X-Robots-Tag", "noindex, nofollow");
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    },

    async scheduled(controller, env, context) {
      if (env.SCANINSTA_DEPLOYMENT_ENV !== "production") return;
      const path = CRON_PATHS.get(controller.cron);
      if (!path) throw new Error("Unexpected ScanInsta cron schedule");
      if (!env.CRON_SECRET) throw new Error("ScanInsta cron authentication is missing");

      const response = await nextWorker.fetch(new Request(new URL(path, "https://scaninsta.com"), {
        headers: { Authorization: `Bearer ${env.CRON_SECRET}` },
      }), env, context);
      await response.body?.cancel();
      if (!response.ok) throw new Error(`ScanInsta cron returned HTTP ${response.status} for ${path}`);
    },
  };
}
