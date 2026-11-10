import "server-only";
import DodoPayments from "dodopayments";
import type { BillingSku } from "./products";

export function createDodoClient(): DodoPayments {
  const bearerToken = process.env.DODO_PAYMENTS_API_KEY?.trim();
  const environment = process.env.DODO_PAYMENTS_ENVIRONMENT?.trim();
  if (!bearerToken || (environment !== "test_mode" && environment !== "live_mode")) {
    throw new Error("DODO_NOT_CONFIGURED");
  }
  return new DodoPayments({
    bearerToken,
    environment,
    webhookKey: process.env.DODO_PAYMENTS_WEBHOOK_KEY?.trim(),
    // The SDK exposes a generic idempotency option but does not set an
    // idempotency header for checkout. Persistent intents protect POSTs instead.
    maxRetries: 0,
    timeout: 10_000,
    logLevel: "off",
  });
}

export function dodoProductId(sku: BillingSku): string {
  if (sku === "pass_1") throw new Error("DODO_PRODUCT_UNSUPPORTED");
  const value = process.env[`DODO_PRODUCT_${sku.toUpperCase()}`]?.trim();
  if (!value || !/^pdt_[a-zA-Z0-9]+$/.test(value)) throw new Error("DODO_PRODUCT_NOT_CONFIGURED");
  return value;
}
