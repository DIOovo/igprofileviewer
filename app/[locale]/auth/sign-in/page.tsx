import type { Metadata } from "next";
import EmailOtpSignIn from "@/components/auth/EmailOtpSignIn";
import { normalizeAuthReturnTo } from "@/lib/auth/paths";
import { getTranslations } from "next-intl/server";

export const metadata: Metadata = {
  title: "Sign in — ScanInsta",
  description: "Sign in to ScanInsta with an email verification code.",
  alternates: { canonical: "/auth/sign-in" },
  robots: { index: false, follow: false },
};

interface SignInPageProps {
  params: Promise<{ locale: string }>;
  searchParams?: Promise<{ returnTo?: string | string[] }>;
}

export default async function SignInPage({ params, searchParams }: SignInPageProps) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "auth" });
  const requestedReturnTo = (await searchParams)?.returnTo;
  const returnTo = normalizeAuthReturnTo(requestedReturnTo);

  return (
    <section className="container-page py-16">
      <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="text-center text-2xl font-bold tracking-tight text-slate-900">
          Sign in to your account
        </h1>
        <p className="mt-2 text-center text-sm text-slate-600">
          We&apos;ll email you a verification code. No password needed.
        </p>
        <div className="mt-6 rounded-xl border border-indigo-100 bg-indigo-50 px-4 py-3 text-center">
          <p className="text-sm font-semibold text-indigo-700">
            {t("welcomePassTitle")}
          </p>
          <p className="mt-1 text-xs leading-5 text-slate-600">
            {t("welcomePassDescription")}
          </p>
        </div>
        <EmailOtpSignIn returnTo={returnTo} />
        <div className="mt-8 border-t border-slate-200 pt-6 text-center">
          <p className="text-sm font-semibold text-slate-900">
            Already purchased a plan or credits?
          </p>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Sign in with the same email to access them on any device.
          </p>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            Your plan and credits are linked to your account, not this device.
          </p>
        </div>
      </div>
    </section>
  );
}
