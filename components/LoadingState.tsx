"use client";

import { useTranslations } from "next-intl";

export default function LoadingState() {
  const t = useTranslations("loadingState");

  return (
    <div
      className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
      role="status"
      aria-live="polite"
    >
      <p className="mb-5 flex items-center gap-2 text-sm font-medium text-slate-500">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-indigo-600" />
        {t("loading")}
      </p>

      <div className="flex flex-col gap-6 sm:flex-row">
        <div className="mx-auto h-24 w-24 shrink-0 animate-pulse rounded-full bg-slate-100 sm:mx-0" />
        <div className="flex-1 space-y-3">
          <div className="h-5 w-40 animate-pulse rounded bg-slate-100" />
          <div className="h-4 w-24 animate-pulse rounded bg-slate-100" />
          <div className="h-4 w-full animate-pulse rounded bg-slate-100" />
          <div className="h-4 w-3/4 animate-pulse rounded bg-slate-100" />
        </div>
      </div>

      <div className="mt-6 grid grid-cols-3 gap-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div
            key={i}
            className="h-16 animate-pulse rounded-xl bg-slate-100"
          />
        ))}
      </div>
    </div>
  );
}
