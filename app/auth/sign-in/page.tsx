import type { Metadata } from "next";
import EmailOtpSignIn from "@/components/auth/EmailOtpSignIn";

export const metadata: Metadata = {
  title: "Sign in — ScanInsta",
  description: "Sign in to ScanInsta with an email verification code.",
  robots: { index: false, follow: false },
};

export default function SignInPage() {
  return (
    <section className="container-page py-16">
      <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="text-center text-2xl font-bold tracking-tight text-slate-900">
          Sign in
        </h1>
        <p className="mt-2 text-center text-sm text-slate-600">
          We&apos;ll email you a verification code. No password needed.
        </p>
        <EmailOtpSignIn />
      </div>
    </section>
  );
}