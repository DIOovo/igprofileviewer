"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLocale } from "next-intl";
import { localizedPath, normalizeToolReturnTo } from "@/lib/auth/paths";

export default function EntitlementNotice({
  notice,
  pricingLink,
}: {
  notice: string;
  pricingLink: string;
}) {
  const locale = useLocale();
  const pathname = usePathname();

  return (
    <div role="alert" className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4 text-center">
      <p className="text-sm text-slate-700">{notice}</p>
      <Link
        href={`${localizedPath(locale, "/pricing")}?returnTo=${encodeURIComponent(
          normalizeToolReturnTo(pathname, locale),
        )}`}
        className="mt-2 inline-block text-sm font-semibold text-indigo-600 hover:text-indigo-700"
      >
        {pricingLink}
      </Link>
    </div>
  );
}