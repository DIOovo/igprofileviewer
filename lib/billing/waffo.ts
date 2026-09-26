import "server-only";

import { WaffoPancake } from "@waffo/pancake-ts";

let client: WaffoPancake | null | undefined;

/**
 * Returns the shared Waffo Pancake client backed by the merchant API key.
 * Returns null when the server is not configured so the caller can fail closed
 * without surfacing which credential is missing.
 */
export function createWaffoClient(): WaffoPancake | null {
  if (client !== undefined) return client;

  const merchantId = process.env.WAFFO_MERCHANT_ID?.trim();
  const privateKey = process.env.WAFFO_PRIVATE_KEY?.trim();

  if (!merchantId || !privateKey) {
    client = null;
    return null;
  }

  client = new WaffoPancake({ merchantId, privateKey });
  return client;
}