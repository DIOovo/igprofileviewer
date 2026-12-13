"use client";

import { useEffect, useRef, type MouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import Logo from "./Logo";
import CreditBalance from "./CreditBalance";
import LanguageSwitcher from "./LanguageSwitcher";
import { authClient } from "@/lib/auth/client";
import { useLocale, useTranslations } from "next-intl";
import { accountPathForLocale } from "@/lib/auth/paths";
import { isNavigationLinkVisible } from "@/lib/i18n/published-pages";
import {
  trackPlausible,
  TRACKING_EVENTS,
  type LoginEventSource,
} from "@/lib/tracking";

const NAV_LINK_KEYS = [
  { href: "/", key: "profileViewer" },
  { href: "/post-viewer", key: "postViewer" },
  { href: "/comment-viewer", key: "commentViewer" },
  { href: "/highlights-viewer", key: "highlightsViewer" },
  { href: "/anonymous-story-viewer", key: "anonymousStoryViewer" },
  { href: "/instapv-alternative", key: "instapvAlternative" },
  { href: "/#features", key: "features" },
  { href: "/#how-it-works", key: "howItWorks" },
  { href: "/pricing", key: "pricing" },
  { href: "/#faq", key: "faq" },
  { href: "/blog", key: "blog" },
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

function openMenuOnHover(event: ReactPointerEvent<HTMLDetailsElement>) {
  if (event.pointerType === "mouse") event.currentTarget.open = true;
}

function closeMenuOnHoverExit(event: ReactPointerEvent<HTMLDetailsElement>) {
  if (event.pointerType === "mouse" && !event.currentTarget.querySelector(":focus-visible")) {
    event.currentTarget.open = false;
  }
}

function closeMenuOnLinkClick(event: MouseEvent<HTMLDetailsElement>) {
  if (event.target instanceof Element && event.target.closest("a")) {
    event.currentTarget.open = false;
  }
}

export default function Header() {
  const { data: session } = authClient.useSession();
  const t = useTranslations("nav");
  const locale = useLocale();
  const navLinks = NAV_LINK_KEYS
    .filter(({ href }) => (href !== "/blog" || locale === "en") && isNavigationLinkVisible(locale, href))
    .map((link) => ({ ...link, label: link.key === "blog" ? "Blog" : t(link.key as any) }));
  const pathname = usePathname();
  const compactMenu = useRef<HTMLDetailsElement>(null);
  const mobileMenu = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const menus = [compactMenu.current, mobileMenu.current];
    const close = () => {
      for (const menu of menus) {
        if (menu) menu.open = false;
      }
    };
    const outside = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return;
      for (const menu of menus) {
        if (menu && !menu.contains(event.target)) menu.open = false;
      }
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const openMenu = menus.find((menu) => menu?.open);
      if (!openMenu) return;
      close();
      openMenu.querySelector("summary")?.focus();
    };
    close();
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    window.addEventListener("popstate", close);
    window.addEventListener("hashchange", close);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
      window.removeEventListener("popstate", close);
      window.removeEventListener("hashchange", close);
    };
  }, [pathname, locale]);
  const accountReturnTo = accountPathForLocale(locale);
  const accountHref = session?.user
    ? "/account"
    : `/auth/sign-in?returnTo=${accountReturnTo}`;

  // The avatar and mobile-menu "My Account" links are only a login entry while
  // signed out; a signed-in session routes them to /account instead. Fire once
  // per explicit click, before navigation, and never on redirects or 401s.
  const trackLoginClick = (source: LoginEventSource) => {
    if (session?.user) return;
    trackPlausible(TRACKING_EVENTS.loginClick, { locale, source });
  };

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200 bg-white/80 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-[1800px] items-center justify-between px-3 sm:px-6 lg:px-8">
        <Logo compactOnMobile />
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-4">
          <nav className="hidden items-center gap-1.5 min-[1800px]:flex">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                data-plausible-click={`nav_${link.key}`}
                data-plausible-section="header_desktop"
                className="whitespace-nowrap rounded-md px-2 py-1.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
              >
                {link.label}
              </Link>
            ))}
          </nav>
          <details
            ref={compactMenu}
            className="relative hidden sm:block min-[1800px]:hidden"
            onPointerEnter={openMenuOnHover}
            onPointerLeave={closeMenuOnHoverExit}
            onClick={closeMenuOnLinkClick}
          >
            <summary className="cursor-pointer list-none rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
              {t("menu")}
            </summary>
            <div className="absolute right-0 top-full w-64 pt-2">
              <nav className="rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
                {navLinks.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    data-plausible-click={`nav_${link.key}`}
                    data-plausible-section="header_menu"
                    className="block rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    {link.label}
                  </Link>
                ))}
              </nav>
            </div>
          </details>
          <CreditBalance />
          <Link
            href="/pricing"
            data-plausible-click="nav_pricing"
            data-plausible-section="header_mobile"
            className="inline-flex min-h-10 items-center rounded-lg bg-indigo-600 px-3 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 sm:hidden"
          >
            {t("pricing")}
          </Link>
          <details
            ref={mobileMenu}
            className="relative sm:hidden"
            onPointerEnter={openMenuOnHover}
            onPointerLeave={closeMenuOnHoverExit}
            onClick={closeMenuOnLinkClick}
          >
            <summary className="flex min-h-10 cursor-pointer list-none items-center rounded-lg border border-slate-200 px-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">
              {t("menu")}
            </summary>
            <div className="absolute right-0 top-full w-64 pt-2">
              <div className="rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
                <nav>
                  {navLinks.filter((link) => link.key !== "pricing").map((link) => (
                    <Link
                      key={link.href}
                      href={link.href}
                      data-plausible-click={`nav_${link.key}`}
                      data-plausible-section="header_mobile_menu"
                      className="block rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                    >
                      {link.label}
                    </Link>
                  ))}
                  <Link
                    href={accountHref}
                    onClick={() => trackLoginClick("mobile_menu")}
                    data-plausible-click="nav_account"
                    data-plausible-section="header_mobile_menu"
                    className="block rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    {t("myAccount")}
                  </Link>
                </nav>
                <div className="mt-2 border-t border-slate-100 pt-2">
                  <LanguageSwitcher />
                </div>
              </div>
            </div>
          </details>
          <div className="hidden sm:block"><LanguageSwitcher /></div>
          <Link
            href={accountHref}
            onClick={() => trackLoginClick("header")}
            data-plausible-click="nav_account"
            data-plausible-section="header_desktop"
            className="hidden h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-500 transition-colors hover:bg-slate-200 hover:text-slate-700 sm:flex"
            aria-label={t("myAccount")}
          >
            <UserAvatarIcon />
          </Link>
          <Link
            href="/#search"
            data-plausible-click="cta_view_profile"
            data-plausible-section="header_desktop"
            className="hidden rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 sm:inline-flex"
          >
            {t("viewProfile")}
          </Link>
        </div>
      </div>
    </header>
  );
}
