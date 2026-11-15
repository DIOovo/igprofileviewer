"use client";

import AccountLookupNotice, { accountLookupReason } from "./AccountLookupNotice";
import { AlertTriangle, Lock } from "lucide-react";
import type { ProfileErrorCode } from "@/lib/types";
import { ERROR_COPY } from "@/lib/errors";
import { useTranslations } from "next-intl";

interface ErrorStateProps {
  code: ProfileErrorCode;
  onRetry?: () => void;
}

export default function ErrorState({ code, onRetry }: ErrorStateProps) {
  const t = useTranslations("errors");
  const tState = useTranslations("errorState");
  if (accountLookupReason(code)) return <AccountLookupNotice code={code} />;
  const copy = ERROR_COPY[code];
  const isPrivate = code === "PRIVATE";

  return (
    <div
      className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm sm:p-8"
      role="alert"
      aria-live="assertive"
    >
      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-amber-50">
        {isPrivate ? (
          <Lock className="h-6 w-6 text-amber-600" aria-hidden="true" />
        ) : (
          <AlertTriangle className="h-6 w-6 text-amber-600" aria-hidden="true" />
        )}
      </div>
      <h3 className="text-lg font-semibold text-slate-900">{t(`${code}_TITLE`)}</h3>
      <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
        {t(`${code}_DESC`)}
      </p>
      {copy.retryable && onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-5 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700"
        >
          {tState("tryAgain")}
        </button>
      ) : null}
    </div>
  );
}
