"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { localizedPath } from "@/lib/auth/paths";
import { TRACKING_EVENTS, trackPlausible } from "@/lib/tracking";

export default function QuotaUpgradeLink({ tool, code }: { tool: string; code: string }) {
  const locale = useLocale();
  const t = useTranslations("common");

  return (
    <Link
      href={localizedPath(locale, "/pricing")}
      onClick={() => trackPlausible(TRACKING_EVENTS.quotaUpgradeClicked, { tool, error_code: code, locale })}
      className="inline-flex min-h-11 items-center justify-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
    >
      {t("upgradeToContinue")}
    </Link>
  );
}
