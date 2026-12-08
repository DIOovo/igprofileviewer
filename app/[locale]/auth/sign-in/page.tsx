import type { Metadata } from "next";
import SignInForm from "@/components/auth/SignInForm";
import { lookupToolForAuthReturnTo, normalizeAuthReturnTo } from "@/lib/auth/paths";
import { getTranslations } from "next-intl/server";

export async function generateMetadata({ params }: SignInPageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "auth" });
  return {
    title: `${t("signIn")} — ScanInsta`,
    description: t("signInSubtitle"),
    alternates: { canonical: "/auth/sign-in" },
    robots: { index: false, follow: false },
  };
}

interface SignInPageProps {
  params: Promise<{ locale: string }>;
  searchParams?: Promise<{ returnTo?: string | string[]; google?: string | string[] }>;
}

export default async function SignInPage({ params, searchParams }: SignInPageProps) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "auth" });
  const query = await searchParams;
  const returnTo = normalizeAuthReturnTo(query?.returnTo);
  const lookupTool = lookupToolForAuthReturnTo(returnTo);
  const googleEnabled = process.env.GOOGLE_SIGN_IN_ENABLED === "true";

  return (
    <section className="container-page py-16">
      <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="text-center text-2xl font-bold tracking-tight text-slate-900">
          {t("signInTitle")}
        </h1>
        {!googleEnabled && (
          <p className="mt-2 text-center text-sm text-slate-600">{t("signInSubtitle")}</p>
        )}
        {lookupTool && (
          <p className="mt-2 text-center text-sm font-medium text-indigo-800">{t("returnToLookup")}</p>
        )}
        <div className="mt-6 rounded-xl border border-indigo-100 bg-indigo-50 px-4 py-3 text-center">
          <p className="text-sm font-semibold text-indigo-700">
            {t("welcomePassTitle")}
          </p>
          <p className="mt-1 text-xs leading-5 text-slate-600">
            {t("welcomePassDescription")}
          </p>
        </div>
        <SignInForm
          returnTo={returnTo}
          googleEnabled={googleEnabled}
          googleRedirectError={query?.google === "failed"}
        />
        <div className="mt-8 border-t border-slate-200 pt-6 text-center">
          <p className="text-sm font-semibold text-slate-900">
            {t("alreadyPurchased")}
          </p>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            {t("alreadyPurchasedDesc")}
          </p>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            {t("planCreditsNote")}
          </p>
        </div>
      </div>
    </section>
  );
}
