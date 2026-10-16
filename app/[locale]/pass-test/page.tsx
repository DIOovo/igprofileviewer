import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import PassTestCheckoutButton from "@/components/PassTestCheckoutButton";
import { localizedPath } from "@/lib/auth/paths";
import { getCurrentUser } from "@/lib/auth/server";
import {
  formatPassTestPrice,
  getPassTestProductId,
  isPassTestEnabled,
  isPassTestUserAuthorized,
  loadPassTestProduct,
} from "@/lib/billing/pass-test";
import { createWaffoClient } from "@/lib/billing/waffo";
import { createDatabaseFromEnv } from "@/lib/db";
import { ensureAppUser, getAccountOverview } from "@/lib/db/entitlements";
import { checkPassTestDatabase, getLatestPassTestOrder } from "@/lib/db/pass-test";

export const metadata: Metadata = {
  title: "One-Time Pass Payment Test",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function PassTestPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ payment?: string }>;
}) {
  const { locale } = await params;
  const query = await searchParams;
  if (!isPassTestEnabled()) notFound();
  const user = await getCurrentUser();
  if (!user) redirect(localizedPath(locale, "/auth/sign-in"));
  if (!isPassTestUserAuthorized(user)) notFound();

  const db = createDatabaseFromEnv();
  const client = createWaffoClient();
  const databaseReady = db ? await checkPassTestDatabase(db).catch(() => false) : false;
  const product = client ? await loadPassTestProduct(client).catch(() => null) : null;

  let overview: Awaited<ReturnType<typeof getAccountOverview>> | null = null;
  let latestOrder: Awaited<ReturnType<typeof getLatestPassTestOrder>> = null;
  if (databaseReady && db) {
    const accountId = await ensureAppUser(db, user);
    [overview, latestOrder] = await Promise.all([
      getAccountOverview(db, accountId),
      getLatestPassTestOrder(db, accountId),
    ]);
  }
  const ready = databaseReady && Boolean(product);

  return (
    <main className="container-page py-12 sm:py-16">
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          <p className="text-sm font-semibold text-indigo-600">Restricted internal test</p>
          <h1 className="mt-1 text-3xl font-bold text-slate-900">One-Time Pass Payment Test</h1>
          <p className="mt-3 text-sm text-slate-600">Signed in{user.email ? ` as ${user.email}` : ""}.</p>
        </div>

        {query.payment === "returned" ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            Payment returned. Check the verified order and Pass balance before treating it as successful.
          </div>
        ) : null}

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-xl font-bold text-slate-900">Readiness</h2>
          <dl className="mt-4 grid gap-4 sm:grid-cols-2">
            <div><dt className="text-sm text-slate-500">Database RPCs</dt><dd className="font-semibold">{databaseReady ? "Ready" : "Not ready"}</dd></div>
            <div><dt className="text-sm text-slate-500">Test product</dt><dd className="break-all font-mono text-sm">{getPassTestProductId() ?? "Not configured"}</dd></div>
            <div><dt className="text-sm text-slate-500">Credits balance</dt><dd className="font-semibold">{overview ? overview.creditsRemaining.toLocaleString("en-US") : "Unavailable"}</dd></div>
            <div><dt className="text-sm text-slate-500">One-Time Pass balance</dt><dd className="font-semibold">{overview ? overview.passesRemaining.toLocaleString("en-US") : "Unavailable"}</dd></div>
          </dl>
          {product ? (
            <div className="mt-5">
              <p className="text-sm text-slate-500">Verified product prices</p>
              <ul className="mt-2 flex flex-wrap gap-2">
                {product.prices.map((price) => <li key={price.currency} className="rounded-full bg-slate-100 px-3 py-1 text-sm font-semibold">{price.currency} {formatPassTestPrice(price)}</li>)}
              </ul>
            </div>
          ) : <p className="mt-5 text-sm font-medium text-red-700">The Waffo test product is not ready. Checkout is blocked.</p>}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-xl font-bold text-slate-900">Checkout</h2>
          {ready && product ? (
            <div className="mt-4 space-y-3">
              {product.prices.map((price) => (
                <div key={price.currency} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4">
                  <span className="font-semibold">{formatPassTestPrice(price)} {price.currency}</span>
                  <PassTestCheckoutButton currency={price.currency} locale={locale} />
                </div>
              ))}
            </div>
          ) : <p className="mt-3 text-sm text-red-700">Checkout is disabled until the database and verified product are ready.</p>}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-bold text-slate-900">Latest test order</h2>
            <form method="get"><button className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold">Refresh balance</button></form>
          </div>
          {latestOrder ? <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className="text-slate-500">Checkout created</dt><dd className="font-semibold">{latestOrder.checkoutCreated ? "Yes" : "No"}</dd></div>
            <div><dt className="text-slate-500">Payment/Webhook status</dt><dd className="font-semibold">{latestOrder.status}</dd></div>
            <div><dt className="text-slate-500">Waffo Order ID</dt><dd className="break-all font-mono">{latestOrder.waffoOrderId ?? "Not received"}</dd></div>
            <div><dt className="text-slate-500">Idempotency</dt><dd className="font-semibold">One intent and order can grant at most once</dd></div>
          </dl> : <p className="mt-3 text-sm text-slate-600">No test Checkout has been created for this account.</p>}
        </section>
      </div>
    </main>
  );
}
