import type { Metadata } from "next";
import PassCheckoutStatus from "@/components/PassCheckoutStatus";
import DodoCheckoutStatus from "@/components/DodoCheckoutStatus";
import { normalizeToolReturnTo } from "@/lib/auth/paths";

export const metadata: Metadata = {
  title: "Confirming payment — ScanInsta",
  description: "Your payment is being confirmed. Access will be applied once payment is verified.",
  alternates: { canonical: "/billing/success" },
  robots: { index: false, follow: false },
};

export default async function BillingSuccessPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ provider?: string | string[]; purchase?: string | string[]; intentId?: string | string[]; returnTo?: string | string[] }>;
}) {
  const [route, query] = await Promise.all([
    params,
    searchParams,
  ]);
  const locale = route.locale;
  if (query.provider === "dodo") {
    return <DodoCheckoutStatus intentId={typeof query.intentId === "string" ? query.intentId : undefined} />;
  }
  const intentId = query.purchase === "pass" && typeof query.intentId === "string"
    ? query.intentId
    : undefined;
  return (
    <PassCheckoutStatus
      intentId={intentId}
      returnTo={normalizeToolReturnTo(query.returnTo, locale)}
    />
  );
}
