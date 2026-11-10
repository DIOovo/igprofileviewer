import "server-only";

export function billingProvider(): "waffo" | "dodo" {
  const value = process.env.BILLING_PROVIDER?.trim();
  if (!value || value === "waffo") return "waffo";
  if (value === "dodo") return "dodo";
  throw new Error("INVALID_BILLING_PROVIDER");
}
