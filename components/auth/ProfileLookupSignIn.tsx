"use client";

import { useEffect, useId, useRef } from "react";
import { useLocale, useTranslations } from "next-intl";
import { localizedPath, normalizeAuthReturnTo } from "@/lib/auth/paths";
import { TRACKING_EVENTS, trackPlausible } from "@/lib/tracking";
import SignInForm from "./SignInForm";

export default function ProfileLookupSignIn({
  username,
  onClose,
  googleEnabled,
}: { username: string; onClose: () => void; googleEnabled: boolean }) {
  const t = useTranslations("heroSearch");
  const locale = useLocale();
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();

  useEffect(() => {
    if (!dialog.current || dialog.current.open) return;
    dialog.current.showModal();
    trackPlausible(TRACKING_EVENTS.profileSignInShown, { locale, tool: "profile", source: "home" });
  }, [locale]);

  return (
    <dialog
      ref={dialog}
      onClose={() => {
        trackPlausible(TRACKING_EVENTS.profileSignInDismissed, { locale, tool: "profile", source: "home" });
        onClose();
      }}
      aria-labelledby={id}
      aria-describedby={`${id}-description`}
      className="m-auto max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] max-w-md overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-xl backdrop:bg-slate-950/55 sm:p-8"
    >
      <h2 id={id} className="text-xl font-bold">{t("lookupSignInTitle", { username })}</h2>
      <p id={`${id}-description`} className="mt-2 text-sm leading-6 text-slate-600">{t("lookupSignInDescription")}</p>
      <SignInForm inline googleEnabled={googleEnabled} returnTo={normalizeAuthReturnTo(`${localizedPath(locale, "/")}#search`)} />
      <button
        type="button"
        onClick={() => dialog.current?.close()}
        className="mt-3 min-h-11 w-full rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
      >
        {t("lookupSignInCancel")}
      </button>
    </dialog>
  );
}
