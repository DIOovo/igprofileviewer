import "server-only";
import type { DatabaseClient } from "@/lib/db";
import { eventId, excludedUser, pvuvEnabled, pvuvEvent } from "@/lib/pvuv/server";
import { isBillingSku } from "./products";
import type { WaffoWebhookEvent } from "./webhook";
import { PASS_TEST_PURPOSE } from "./pass-test";

export function majorAmount(minor: number, currency: string): number | undefined {
  if (!/^[A-Z]{3}$/.test(currency) || !Number.isSafeInteger(minor) || minor <= 0) return;
  try {
    const decimals = new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits;
    return minor / (10 ** (decimals ?? 2));
  } catch { return; }
}

export async function reportVerifiedPayment(db: DatabaseClient, payment: {
  provider: "dodo" | "waffo"; accountId: string; paymentId: string;
  sku: string; amount: number; currency: string; renewal?: boolean;
}) {
  if (!pvuvEnabled() || !isBillingSku(payment.sku) || !Number.isFinite(payment.amount)
    || payment.amount <= 0 || !/^[A-Z]{3}$/.test(payment.currency)) return;
  try {
    const [account] = await db.query<{ email: string | null; auth_provider_user_id: string; analytics_internal: boolean }>(
      "select email, auth_provider_user_id, analytics_internal from public.app_users where id = $1::uuid", [payment.accountId],
    );
    if (!account || account.analytics_internal || excludedUser(account.email, account.auth_provider_user_id)) return;
    await pvuvEvent({
      name: payment.renewal ? "renewal" : "purchase",
      // A different webhook delivery for the same payment cannot inflate revenue.
      id: eventId("payment", payment.provider, payment.paymentId), user_id: payment.accountId,
      revenue: payment.amount, currency: payment.currency,
      props: { provider: payment.provider, plan: payment.sku, revenue_basis: "customer_paid_gross" },
    });
  } catch { console.error("[pvuv] payment analytics unavailable"); }
}

export async function reportWaffoPayment(db: DatabaseClient, event: WaffoWebhookEvent) {
  const { data } = event;
  const raw = data.chargedAmount ?? data.amount;
  if (event.eventType !== "order.completed" || !data.orderId || !data.merchantProvidedBuyerIdentity
    || (data.orderStatus && data.orderStatus !== "completed")
    || data.orderMetadata?.billingPurpose === PASS_TEST_PURPOSE
    || typeof raw !== "string" || !/^\d+(?:\.\d+)?$/.test(raw)) return;
  await reportVerifiedPayment(db, {
    provider: "waffo", accountId: data.merchantProvidedBuyerIdentity, paymentId: data.orderId,
    sku: data.orderMetadata?.sku ?? "", amount: Number(raw), currency: data.currency?.toUpperCase() ?? "",
  });
}
