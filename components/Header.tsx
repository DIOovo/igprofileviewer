"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useRef, type MouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode, type Ref, type SyntheticEvent } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import Logo from "./Logo";
import CreditBalance from "./CreditBalance";
import LanguageSwitcher from "./LanguageSwitcher";
import { authClient } from "@/lib/auth/client";
import { useLocale, useTranslations } from "next-intl";
import { accountPathForLocale } from "@/lib/auth/paths";
import { isNavigationLinkVisible, isPagePublished } from "@/lib/i18n/published-pages";
import type { Locale } from "@/i18n/config";
import {
  trackPlausible,
  TRACKING_EVENTS,
  type LoginEventSource,
} from "@/lib/tracking";

const TOOL_LINKS = [
  { href: "/", key: "profileViewer" },
  { href: "/post-viewer", key: "postViewer" },
  { href: "/comment-viewer", key: "commentViewer" },
  { href: "/highlights-viewer", key: "highlightsViewer" },
  { href: "/anonymous-story-viewer", key: "anonymousStoryViewer" },
  { href: "/tagged-viewer", key: "taggedViewer" },
] as const;

const NAV_LINKS = [
  { href: "/#features", key: "features" },
  { href: "/#how-it-works", key: "howItWorks" },
  { href: "/#faq", key: "faq" },
  { href: "/blog", key: "blog" },
  { href: "/instapv-alternative", key: "instapvAlternative" },
] as const;

type HeaderLink = { href: string; key: string; label: string };
type HeaderSection = "header_desktop" | "header_menu" | "header_mobile_menu";

const desktopLinkStyle = "whitespace-nowrap rounded-md px-2 py-1.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900";
const menuLinkStyle = "block rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50";
const summaryStyle = "flex min-h-10 cursor-pointer list-none items-center gap-1.5 rounded-lg text-sm font-semibold text-slate-700 hover:bg-slate-50 [&::-webkit-details-marker]:hidden";
const panelStyle = "rounded-xl border border-slate-200 bg-white p-2 shadow-xl";
const pricingStyle = "min-h-10 shrink-0 items-center whitespace-nowrap rounded-lg px-3 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900";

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

function closeMenu(menu: HTMLDetailsElement) {
  menu.open = false;
  const tools = menu.querySelector<HTMLDetailsElement>("details[data-header-tools][open]");
  if (tools) tools.open = false;
}

function openMenuOnHover(event: ReactPointerEvent<HTMLDetailsElement>) {
  if (event.pointerType === "mouse") event.currentTarget.open = true;
}

function closeMenuOnHoverExit(event: ReactPointerEvent<HTMLDetailsElement>) {
  if (event.pointerType === "mouse" && !event.currentTarget.querySelector(":focus-visible")) {
    closeMenu(event.currentTarget);
  }
}

function closeMenuOnLinkClick(event: MouseEvent<HTMLDetailsElement>) {
  if (event.target instanceof Element && event.target.closest("a")) {
    closeMenu(event.currentTarget);
  }
}

function resetSubmenuOnToggle(event: SyntheticEvent<HTMLDetailsElement>) {
  if (event.target === event.currentTarget && !event.currentTarget.open) {
    closeMenu(event.currentTarget);
  }
}

function HeaderNavigation({
  section, links, tools, toolsLabel, navLabel, pathname, toolsRef, children,
}: {
  section: HeaderSection;
  links: HeaderLink[];
  tools: HeaderLink[];
  toolsLabel: string;
  navLabel: string;
  pathname: string;
  toolsRef?: Ref<HTMLDetailsElement>;
  children?: ReactNode;
}) {
  const desktop = section === "header_desktop";
  const renderLink = ({ href, key, label }: HeaderLink, className: string) => (
    <Link
      key={href}
      href={href}
      aria-current={pathname === href ? "page" : undefined}
      data-plausible-click={`nav_${key}`}
      data-plausible-section={section}
      className={className}
    >
      {label}
    </Link>
  );

  return (
    <nav aria-label={navLabel} data-header-navigation={section} className={desktop ? "hidden items-center gap-0.5 xl:flex 2xl:gap-1.5" : ""}>
      <details ref={toolsRef} data-header-tools className="group/tools relative" onClick={closeMenuOnLinkClick}>
        <summary className={`${summaryStyle} ${desktop ? "px-2" : "justify-between px-3"}`}>
          {toolsLabel}
          <ChevronDown className="h-4 w-4 shrink-0 text-slate-500 group-open/tools:rotate-180" aria-hidden="true" />
        </summary>
        <div className={desktop ? `absolute left-0 top-full z-10 mt-2 w-56 ${panelStyle}` : "ml-3 border-l border-slate-200 pl-2"}>
          {tools.map((link) => renderLink(link, menuLinkStyle))}
        </div>
      </details>
      {links.map((link) => renderLink(link, desktop ? desktopLinkStyle : menuLinkStyle))}
      {children}
    </nav>
  );
}

export default function Header() {
  const { data: session } = authClient.useSession();
  const t = useTranslations("nav");
  const locale = useLocale();
  const pathname = usePathname();
  const tools = TOOL_LINKS
    .filter(({ href }) => isPagePublished(locale as Locale, href))
    .map((link) => ({ ...link, label: t(link.key) }));
  const links = NAV_LINKS
    .filter(({ href }) => (href !== "/blog" || locale === "en") && isNavigationLinkVisible(locale, href))
    .map((link) => ({ ...link, label: link.key === "blog" ? "Blog" : t(link.key === "instapvAlternative" ? "instapvAlternativeShort" : link.key) }));
  const navigation = { tools, links, toolsLabel: t("tools"), navLabel: t("menu"), pathname };
  const desktopTools = useRef<HTMLDetailsElement>(null);
  const compactMenu = useRef<HTMLDetailsElement>(null);
  const mobileMenu = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const menus = [desktopTools.current, compactMenu.current, mobileMenu.current];
    const close = () => {
      for (const menu of menus) if (menu) closeMenu(menu);
    };
    const outside = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return;
      for (const menu of menus) {
        if (menu && !menu.contains(event.target)) closeMenu(menu);
      }
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const target = event.target instanceof Node ? event.target : null;
      const menu = menus.find((candidate) => candidate?.open && target && candidate.contains(target))
        ?? menus.find((candidate) => candidate?.open);
      if (!menu) return;
      const tools = menu.querySelector<HTMLDetailsElement>("details[data-header-tools][open]");
      const expanded = tools && target && tools.contains(target) ? tools : menu;
      closeMenu(expanded);
      expanded.querySelector("summary")?.focus();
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
  const accountHref = session?.user ? "/account" : `/auth/sign-in?returnTo=${accountReturnTo}`;

  const trackLoginClick = (source: LoginEventSource) => {
    if (session?.user) return;
    trackPlausible(TRACKING_EVENTS.loginClick, { locale, source });
  };

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200 bg-white/80 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-[1800px] items-center justify-between gap-3 px-3 sm:px-6 xl:px-4 2xl:px-8">
        <Logo compactOnMobile className="shrink-0" />
        <div className="ml-auto flex min-w-0 items-center gap-1.5 sm:gap-2 2xl:gap-4">
          <HeaderNavigation {...navigation} section="header_desktop" toolsRef={desktopTools} />
          <CreditBalance />
          <Link href="/pricing" data-plausible-click="nav_pricing" data-plausible-section="header_mobile" className={`inline-flex ${pricingStyle} sm:hidden`}>
            {t("pricing")}
          </Link>
          <Link href="/pricing" data-plausible-click="nav_pricing" data-plausible-section="header_desktop" className={`hidden sm:inline-flex ${pricingStyle}`}>
            {t("pricing")}
          </Link>
          <details
            ref={compactMenu}
            className="relative hidden sm:block xl:hidden"
            onPointerEnter={openMenuOnHover}
            onPointerLeave={closeMenuOnHoverExit}
            onClick={closeMenuOnLinkClick}
            onToggle={resetSubmenuOnToggle}
          >
            <summary className={`${summaryStyle} border border-slate-200 px-3`}>{t("menu")}</summary>
            <div className="absolute right-0 top-full w-64 pt-2">
              <div className={`max-h-[calc(100dvh-5rem)] overflow-y-auto ${panelStyle}`}>
                <HeaderNavigation {...navigation} section="header_menu" />
              </div>
            </div>
          </details>
          <details
            ref={mobileMenu}
            className="relative sm:hidden"
            onPointerEnter={openMenuOnHover}
            onPointerLeave={closeMenuOnHoverExit}
            onClick={closeMenuOnLinkClick}
            onToggle={resetSubmenuOnToggle}
          >
            <summary className={`${summaryStyle} border border-slate-200 px-2.5`}>{t("menu")}</summary>
            <div className="absolute right-0 top-full w-64 max-w-[calc(100vw-1.5rem)] pt-2">
              <div className={`max-h-[calc(100dvh-5rem)] overflow-y-auto ${panelStyle}`}>
                <HeaderNavigation {...navigation} section="header_mobile_menu">
                  <Link
                    href={accountHref}
                    onClick={() => trackLoginClick("mobile_menu")}
                    data-plausible-click="nav_account"
                    data-plausible-section="header_mobile_menu"
                    className={menuLinkStyle}
                  >
                    {t("myAccount")}
                  </Link>
                </HeaderNavigation>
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
            className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500 transition-colors hover:bg-slate-200 hover:text-slate-700 sm:flex"
            aria-label={t("myAccount")}
          >
            <UserAvatarIcon />
          </Link>
          <Link
            href="/#search"
            data-plausible-click="cta_view_profile"
            data-plausible-section="header_desktop"
            className="hidden shrink-0 whitespace-nowrap rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 sm:inline-flex"
          >
            {t("viewProfile")}
          </Link>
        </div>
      </div>
    </header>
  );
}
