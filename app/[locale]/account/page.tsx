import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/server";
import { createDatabaseFromEnv } from "@/lib/db";
import { ensureAppUser, getAccountOverview } from "@/lib/db/entitlements";
import { PLAN_LIMITS } from "@/lib/entitlements/plans";
import { localizedPath, signInPathForLocale } from "@/lib/auth/paths";
import { getTranslations } from "next-intl/server";
import FeatureProposalForm from "@/components/FeatureProposalForm";
import { featureProposalsEnabled, listAccountFeatureProposals } from "@/lib/feedback/proposals";

export const metadata: Metadata = {
  title: "My Account — ScanInsta",
  description: "View your ScanInsta plan and available credits.",
  alternates: { canonical: "/account" },
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

function titleCase(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function formatDate(date: Date) {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(date);
}

export default async function AccountPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(signInPathForLocale(locale));

  const db = createDatabaseFromEnv();
  if (!db) throw new Error("Account database is not configured");
  const accountId = await ensureAppUser(db, user);
  const proposalsEnabled = featureProposalsEnabled();
  const [account, tPass, tProposal, proposals] = await Promise.all([
    getAccountOverview(db, accountId),
    getTranslations("oneTimePass"),
    getTranslations("featureProposals"),
    proposalsEnabled ? listAccountFeatureProposals(db, accountId).catch(() => null) : null,
  ]);
  const allowance = account.plan === "free" || account.planIsGift || account.subscriptionStatus !== "active"
    ? null
    : PLAN_LIMITS[account.plan].monthlyCredits;
  const rewardDate = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  });

  return (
    <section className="container-page py-12 sm:py-16">
      <div className="mx-auto max-w-4xl">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-indigo-600">Account</p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">
              My Account
            </h1>
            {user.email ? <p className="mt-2 text-sm text-slate-600">{user.email}</p> : null}
          </div>
          <form action={localizedPath(locale, "/auth/logout")} method="post">
            <button
              type="submit"
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
            >
              Sign out
            </button>
          </form>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm font-medium text-slate-500">Current plan</p>
            <p className="mt-2 text-2xl font-bold text-slate-900">{account.planIsGift ? tProposal("giftPlan") : titleCase(account.plan)}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm font-medium text-slate-500">Subscription status</p>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {account.subscriptionStatus
                ? titleCase(account.subscriptionStatus)
                : "No active subscription"}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm font-medium text-slate-500">Credits remaining</p>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {account.creditsRemaining.toLocaleString("en-US")}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm font-medium text-slate-500">{tPass("accountLabel")}</p>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {account.passesRemaining.toLocaleString("en-US")}
            </p>
          </div>
        </div>

        {account.rewardExpiresAt && (
          <p className="mt-4 rounded-lg bg-indigo-50 p-4 text-sm font-medium text-indigo-900">
            {tProposal("rewardActive", { date: rewardDate.format(account.rewardExpiresAt) })}
          </p>
        )}

        {allowance !== null ? (
          <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm font-medium text-slate-500">Monthly plan allowance</p>
            <p className="mt-2 text-lg font-semibold text-slate-900">
              {allowance.toLocaleString("en-US")} credits per month
            </p>
          </div>
        ) : null}

        <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-xl font-bold text-slate-900">Credit Packs</h2>
          {account.activeCreditPacks.length ? (
            <div className="mt-4 divide-y divide-slate-100">
              {account.activeCreditPacks.map((pack, index) => (
                <div key={`${pack.type}-${pack.expiresAt.toISOString()}-${index}`} className="py-4 first:pt-0 last:pb-0">
                  <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                    <p className="font-semibold text-slate-900">
                      {pack.amount.toLocaleString("en-US")}-credit pack
                    </p>
                    <p className="text-sm font-medium text-indigo-600">
                      {pack.creditsRemaining.toLocaleString("en-US")} credits remaining
                    </p>
                  </div>
                  <p className="mt-1 text-sm text-slate-500">
                    Expires {formatDate(pack.expiresAt)}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-3 text-sm text-slate-600">No active credit packs.</p>
          )}
        </div>

        {proposalsEnabled && (
          <section id="feature-suggestions" className="mt-8 scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-xl font-bold text-slate-900">{tProposal("title")}</h2>
            <div className="mt-4 max-w-2xl text-sm"><FeatureProposalForm inAccount /></div>
            {proposals && proposals.length > 0 && (
              <ul aria-label={tProposal("history")} className="mt-4 divide-y divide-slate-200 border-t border-slate-200 text-sm">
                {proposals.map((proposal) => (
                  <li key={proposal.id} className="space-y-1 py-3">
                    <p className="font-medium whitespace-pre-wrap break-words text-slate-900">{proposal.goal}</p>
                    <p className="text-indigo-900">
                      {proposal.reward_expires_at
                        ? tProposal("accepted", { date: rewardDate.format(new Date(proposal.reward_expires_at)) })
                        : tProposal("pending")}
                    </p>
                  </li>
                ))}
              </ul>
            )}
            {proposals === null && <p className="mt-3 text-sm text-slate-600">{tProposal("historyError")}</p>}
          </section>
        )}

        <aside className="mt-8 rounded-2xl border border-indigo-100 bg-indigo-50 p-6">
          <h2 className="text-lg font-bold text-slate-900">
            Using ScanInsta on another device?
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-700">
            Sign in with the same email you used when purchasing your plan or credits.
            Your account, subscription, and remaining credits will be available automatically.
          </p>
          <p className="mt-2 text-sm font-medium text-indigo-700">
            No manual transfer is required.
          </p>
        </aside>
      </div>
    </section>
  );
}
