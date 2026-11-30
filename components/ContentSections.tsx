import Link from "next/link";
import { Link as LocalizedLink } from "@/i18n/navigation";
import { getLocale, getTranslations } from "next-intl/server";

export default async function ContentSections() {
  const [t, locale] = await Promise.all([getTranslations("contentSections"), getLocale()]);

  return (
    <section className="container-page py-14">
      <div className="mx-auto max-w-3xl space-y-12">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            {t("section1Title")}
          </h2>
          <p className="mt-4 text-base leading-relaxed text-slate-600">
            {t("section1Body")}
          </p>
        </div>

        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            {t("section2Title")}
          </h2>
          <p className="mt-4 text-base leading-relaxed text-slate-600">
            {t("section2Body")}
          </p>
        </div>

        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            {t("section3Title")}
          </h2>
          <p className="mt-4 text-base leading-relaxed text-slate-600">
            {t("section3Body")}
          </p>
        </div>

        <div className="pt-2 text-center">
          <p className="mb-4 text-sm leading-relaxed text-slate-600">
            <LocalizedLink
              href="/instapv-alternative"
              className="font-semibold text-indigo-600 transition-colors hover:text-indigo-700"
            >
              {t("instapvAlternativeLink")}
            </LocalizedLink>
          </p>
          {locale !== "pt-br" ? (
            <Link
              href="/guides"
              className="inline-flex items-center gap-1 text-sm font-semibold text-indigo-600 transition-colors hover:text-indigo-700"
            >
              {t("exploreGuides")}
            </Link>
          ) : null}
        </div>
      </div>
    </section>
  );
}
