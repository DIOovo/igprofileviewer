"use client";

import Logo from "./Logo";
import { authClient } from "@/lib/auth/client";

const NAV_LINKS = [
  { href: "#features", label: "Features" },
  { href: "#how-it-works", label: "How it works" },
  { href: "#faq", label: "FAQ" },
  { href: "/pricing", label: "Pricing" },
];

export default function Header() {
  const { data: session, isPending } = authClient.useSession();
  const accountLink = isPending ? null : session?.user ? (
    <a
      href="/account"
      className="text-sm font-medium text-slate-600 transition-colors hover:text-slate-900"
    >
      My Account
    </a>
  ) : (
    <a
      href="/auth/sign-in"
      className="text-sm font-medium text-slate-600 transition-colors hover:text-slate-900"
    >
      Sign in
    </a>
  );

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200 bg-white/80 backdrop-blur">
      <div className="container-page flex h-16 items-center justify-between">
        <Logo />
        <div className="flex items-center gap-4 sm:gap-6">
          <nav className="hidden items-center gap-6 sm:flex">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="text-sm font-medium text-slate-600 transition-colors hover:text-slate-900"
              >
                {link.label}
              </a>
            ))}
          </nav>
          {accountLink}
          <a
            href="#search"
            className="hidden rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 sm:inline-flex"
          >
            View a profile
          </a>
        </div>
      </div>
    </header>
  );
}
