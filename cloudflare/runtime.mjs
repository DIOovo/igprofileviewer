import { isIP } from "node:net";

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
  };
}
