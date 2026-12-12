export const INTERNAL_ANALYTICS_COOKIE = "scaninsta_internal_analytics";

export function hasInternalAnalyticsCookie(request: Request): boolean {
  return (request.headers.get("cookie") ?? "").split(";")
    .some((cookie) => cookie.trim() === `${INTERNAL_ANALYTICS_COOKIE}=1`);
}
