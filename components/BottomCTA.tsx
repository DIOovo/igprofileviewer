"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { localizedPath } from "@/lib/auth/paths";

export default function BottomCTA({ freeTierEnabled = true }: { freeTierEnabled?: boolean } = {}) {
  const t = useTranslations("bottomCTA");
  const locale = useLocale();

  function scrollToSearch() {
    document
      .getElementById("search-input")
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
    requestAnimationFrame(() => {
      document.getElementById("search-input")?.focus({ preventScroll: true });
    });
  }

  return (
    <section className="container-page py-14">
      <div className="rounded-3xl bg-gradient-to-br from-indigo-600 to-violet-600 px-6 py-14 text-center">
        <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
          {freeTierEnabled ? t("titleFree") : t("titlePaid")}
        </h2>
        <p className="mt-3 text-sm text-indigo-100">
          {freeTierEnabled ? t("subtitleFree") : t("subtitlePaid")}
        </p>
        <button
          type="button"
          onClick={scrollToSearch}
          data-plausible-click="cta_view_profile"
          data-plausible-section="home_bottom_cta"
          className="mt-7 inline-flex items-center gap-2 rounded-xl bg-white px-7 py-3 text-base font-semibold text-indigo-700 shadow-sm transition-colors hover:bg-indigo-50"
        >
          {t("viewProfile")}
        </button>
        <div className="mt-4">
          <Link
            href={localizedPath(locale, "/pricing")}
            data-plausible-click="cta_pricing"
            data-plausible-section="home_bottom_cta"
            className="text-sm font-semibold text-indigo-100 underline-offset-4 hover:text-white hover:underline"
          >
            {t("seePricing")}
          </Link>
        </div>
      </div>
    </section>
  );
}
