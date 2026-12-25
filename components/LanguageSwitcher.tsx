"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { locales, type Locale } from "@/i18n/config";
import { usePathname, useRouter } from "@/i18n/navigation";

const localeFlags: Record<Locale, string> = {
  en: "🇺🇸",
  de: "🇩🇪",
  fr: "🇫🇷",
  "pt-br": "🇧🇷",
  es: "🇪🇸",
};

const localeCodes: Record<Locale, string> = {
  en: "EN",
  de: "DE",
  fr: "FR",
  "pt-br": "PT-BR",
  es: "ES",
};

export default function LanguageSwitcher() {
  const t = useTranslations("nav");
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, []);

  function handleLocaleChange(newLocale: Locale) {
    const englishOnly = pathname === "/tagged-viewer" || pathname === "/blog" || pathname.startsWith("/blog/");
    router.replace(englishOnly && newLocale !== "en" ? "/" : pathname, { locale: newLocale });
    setOpen(false);
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
        aria-label={t("selectLanguage")}
        aria-expanded={open}
      >
        <span className="text-base leading-none">{localeFlags[locale as Locale]}</span>
        <span className="hidden sm:inline">{localeCodes[locale as Locale]}</span>
        <svg
          className={`h-3.5 w-3.5 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`}
          viewBox="0 0 20 20"
          fill="currentColor"
          aria-hidden="true"
        >
          <path
            fillRule="evenodd"
            d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
            clipRule="evenodd"
          />
        </svg>
      </button>
      {open && (
        <div className="absolute right-0 top-full z-50 mt-1 w-36 rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
          {locales.map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => handleLocaleChange(l)}
              data-plausible-click={`language_${l}`}
              data-plausible-section="language_switcher"
              className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-slate-50 ${
                l === locale ? "bg-slate-50 font-semibold text-slate-900" : "text-slate-700"
              }`}
            >
              <span className="text-base leading-none">{localeFlags[l]}</span>
              <span>{localeCodes[l]}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
