"use client";
import { Info, Lock } from "lucide-react";
import { useTranslations } from "next-intl";

export function accountLookupReason(code: string) {
  switch (code) {
    case "PRIVATE": case "PRIVATE_ACCOUNT": return "private";
    case "NOT_FOUND": case "ACCOUNT_NOT_FOUND": return "notFound";
    case "PRIVATE_OR_UNAVAILABLE": return "unavailable";
    case "UPSTREAM_UNAVAILABLE": return "temporary";
    default: return null;
  }
}

export default function AccountLookupNotice({ code }: { code: string }) {
  const t = useTranslations("accountLookupNotice");
  const reason = accountLookupReason(code);
  if (!reason) return null;
  const Icon = reason === "private" ? Lock : Info;
  return (
    <div role="status" aria-live="polite" className="mx-auto mt-6 max-w-2xl rounded-xl border border-slate-200 bg-white p-6 text-center text-slate-900">
      <Icon aria-hidden="true" className="mx-auto mb-3 h-6 w-6 text-slate-500" />
      <h3 className="text-lg font-semibold">{t(`${reason}.title`)}</h3>
      <p className="mx-auto mt-2 max-w-prose text-sm text-slate-600">{t(`${reason}.description`)}</p>
    </div>
  );
}
