import type { Metadata } from "next";
import Link from "next/link";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Payment received — ScanInsta",
  description: "Your payment is being confirmed. Access will be applied once payment is verified.",
  alternates: { canonical: "/billing/success" },
  robots: { index: false, follow: false },
};

export default function BillingSuccessPage() {
  return (
    <main className="container-page py-16">
      <div className="mx-auto max-w-lg text-center">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">
          Payment received
        </h1>
        <p className="mt-4 text-base text-slate-600">
          We&apos;re confirming your payment with {site.name}. Your plan, credits, or Pass will be
          applied to your account as soon as payment is verified.
        </p>
        <Link
          href="/#search"
          className="mt-7 inline-flex items-center justify-center rounded-xl bg-indigo-600 px-7 py-3 text-base font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700"
        >
          View a profile
        </Link>
      </div>
    </main>
  );
}
