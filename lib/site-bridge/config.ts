export const SITE_BRIDGE_PATH = "/api/site-bridge";

export const SITE_BRIDGE_RESPONSE_HEADERS = {
  "Cache-Control": "no-store",
  "Content-Type": "application/json",
};

export function getSiteBridgeSecret(): string | undefined {
  const secret = process.env.SITE_BRIDGE_SECRET;
  return secret?.length === 64 ? secret : undefined;
}
