"use client";

import Link from "next/link";
import Logo from "./Logo";
import CreditBalance from "./CreditBalance";
import { authClient } from "@/lib/auth/client";

const NAV_LINKS = [
  { href: "/", label: "Profile Viewer" },
  { href: "/post-viewer", label: "Post Viewer" },
  { href: "/highlights-viewer", label: "Highlights Viewer" },
  { href: "/anonymous-story-viewer", label: "Anonymous Story Viewer" },
  { href: "/#features", label: "Features" },
  { href: "/#how-it-works", label: "How it works" },
  { href: "/pricing", label: "Pricing" },
  { href: "/#faq", label: "FAQ" },
];

export default function Header() {
  const { data: session } = authClient.useSession();
  const accountHref = session?.user
    ? "/account"
    : "/auth/sign-in?returnTo=/account";

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200 bg-white/80 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-[1500px] items-center justify-between px-4 sm:px-6 lg:px-8">
        <Logo />
        <div className="flex items-center gap-4 sm:gap-6">
          <nav className="hidden items-center gap-3 xl:flex">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="whitespace-nowrap text-sm font-medium text-slate-600 transition-colors hover:text-slate-900"
              >
                {link.label}
              </a>
            ))}
          </nav>
          <details className="relative xl:hidden">
            <summary className="cursor-pointer list-none rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
              Menu
            </summary>
            <nav className="absolute right-0 top-12 w-64 rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
              {NAV_LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  className="block rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  {link.label}
                </a>
              ))}
            </nav>
          </details>
          <CreditBalance />
          <a
            href={accountHref}
            className="text-sm font-medium text-slate-600 transition-colors hover:text-slate-900"
          >
            My Account
          </a>
          <Link
            href="/#search"
            className="hidden rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 sm:inline-flex"
          >
            View a profile
          </Link>
        </div>
      </div>
    </header>
  );
}
