export const locales = ["en", "de", "fr", "pt-br"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "en";

export const localeNames: Record<Locale, string> = {
  en: "English",
  de: "Deutsch",
  fr: "Français",
  "pt-br": "Português (BR)",
};

export const localeLangTags: Record<Locale, string> = {
  en: "en",
  de: "de",
  fr: "fr",
  "pt-br": "pt-br",
};
