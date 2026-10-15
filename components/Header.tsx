"use client";

import { Link } from "@/i18n/navigation";
import Logo from "./Logo";
import CreditBalance from "./CreditBalance";
import LanguageSwitcher from "./LanguageSwitcher";
import { authClient } from "@/lib/auth/client";
import { useLocale, useTranslations } from "next-intl";
import { accountPathForLocale } from "@/lib/auth/paths";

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

function UserAvatarIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden="true">
      <circle cx="12" cy="8" r="4" fill="currentColor" />
      <path
        d="M4 20c0-3.3 3.6-6 8-6s8 2.7 8 6"
        fill="currentColor"
      />
    </svg>
  );
}

export default function Header() {
  const { data: session } = authClient.useSession();
  const t = useTranslations("nav");
  const locale = useLocale();
  const accountReturnTo = accountPathForLocale(locale);
  const accountHref = session?.user
    ? "/account"
    : `/auth/sign-in?returnTo=${accountReturnTo}`;

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200 bg-white/80 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-[1800px] items-center justify-between px-4 sm:px-6 lg:px-8">
        <Logo />
        <div className="flex items-center gap-3 sm:gap-4">
          <nav className="hidden items-center gap-1.5 min-[1800px]:flex">
            {NAV_LINK_KEYS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="whitespace-nowrap rounded-md px-2 py-1.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
              >
                {t(link.key as any)}
              </Link>
            ))}
          </nav>
          <details className="relative min-[1800px]:hidden">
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
          <CreditBalance />
          <LanguageSwitcher />
          <Link
            href={accountHref}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-500 transition-colors hover:bg-slate-200 hover:text-slate-700"
            aria-label={t("myAccount")}
          >
            <UserAvatarIcon />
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
