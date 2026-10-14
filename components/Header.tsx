"use client";

import { Link } from "@/i18n/navigation";
import Logo from "./Logo";
import CreditBalance from "./CreditBalance";
import LanguageSwitcher from "./LanguageSwitcher";
import { authClient } from "@/lib/auth/client";
import { useTranslations } from "next-intl";

const NAV_LINK_KEYS = [
  { href: "/", key: "profileViewer" },
  { href: "/post-viewer", key: "postViewer" },
  { href: "/highlights-viewer", key: "highlightsViewer" },
  { href: "/anonymous-story-viewer", key: "anonymousStoryViewer" },
  { href: "/#features", key: "features" },
  { href: "/#how-it-works", key: "howItWorks" },
  { href: "/pricing", key: "pricing" },
  { href: "/#faq", key: "faq" },
];

export default function Header() {
  const { data: session } = authClient.useSession();
  const t = useTranslations("nav");
  const accountHref = session?.user
    ? "/account"
    : "/auth/sign-in?returnTo=/account";

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200 bg-white/80 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-[1500px] items-center justify-between overflow-hidden px-4 sm:px-6 lg:px-8">
        <Logo />
        <div className="flex items-center gap-4 sm:gap-6">
          <nav className="hidden items-center gap-3 xl:flex">
            {NAV_LINK_KEYS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="whitespace-nowrap text-sm font-medium text-slate-600 transition-colors hover:text-slate-900"
              >
                {t(link.key as any)}
              </Link>
            ))}
          </nav>
          <details className="relative xl:hidden">
            <summary className="cursor-pointer list-none rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
              {t("menu")}
            </summary>
            <nav className="absolute right-0 top-12 w-64 rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
              {NAV_LINK_KEYS.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="block rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  {t(link.key as any)}
                </Link>
              ))}
            </nav>
          </details>
          <LanguageSwitcher />
          <CreditBalance />
          <Link
            href={accountHref}
            className="text-sm font-medium text-slate-600 transition-colors hover:text-slate-900"
          >
            {t("myAccount")}
          </Link>
          <Link
            href="/#search"
            className="hidden rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 sm:inline-flex"
          >
            {t("viewProfile")}
          </Link>
        </div>
      </div>
    </header>
  );
}
