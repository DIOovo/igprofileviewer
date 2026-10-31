import { Check, Minus } from "lucide-react";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { localizedPath } from "@/lib/auth/paths";

const DEFAULT_ROW_KEYS = [
  { featureKey: "installFeature", browserKey: "installBrowser", appKey: "installApp" },
  { featureKey: "loginFeature", browserKey: "loginBrowser", appKey: "loginApp" },
  { featureKey: "privateAccountsFeature", browserKey: "privateAccountsBrowser", appKey: "privateAccountsApp" },
  { featureKey: "priceFeature", browserKey: "priceBrowserFree", appKey: "priceApp" },
] as const;

export default async function ComparisonTable({
  title,
  description,
  rows,
  dataSection,
  showPricingLink = true,
  freeTierEnabled = true,
}: {
  title?: string;
  description?: string | null;
  rows?: ReadonlyArray<{ feature: string; browser: string; app: string }>;
  dataSection?: string;
  showPricingLink?: boolean;
  freeTierEnabled?: boolean;
} = {}) {
  const t = await getTranslations("comparisonTable");
  const locale = await getLocale();

  const resolvedTitle = title ?? t("title");
  const resolvedDescription = description !== undefined ? description : t("description");

  let resolvedRows: ReadonlyArray<{ feature: string; browser: string; app: string }>;
  if (rows) {
    resolvedRows = freeTierEnabled
      ? rows
      : rows.map((r) =>
          r.feature === t("priceFeature") ? { ...r, browser: t("priceBrowserSeePlans") } : r,
        );
  } else {
    resolvedRows = DEFAULT_ROW_KEYS.map((key) => ({
      feature: t(key.featureKey),
      browser: !freeTierEnabled && key.featureKey === "priceFeature"
        ? t("priceBrowserSeePlans")
        : t(key.browserKey),
      app: t(key.appKey),
    }));
  }

  return (
    <section data-section={dataSection} className="container-page py-14">
      <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
        {resolvedTitle}
      </h2>
      {resolvedDescription ? <p className="mx-auto mt-3 max-w-xl text-center text-slate-600">{resolvedDescription}</p> : null}

      <div className="mt-10 overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full min-w-[560px] border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200">
              <th className="px-5 py-4 text-sm font-semibold text-slate-500">
                {t("featureColumn")}
              </th>
              <th className="bg-indigo-50/60 px-5 py-4 text-sm font-semibold text-slate-900">
                {t("scanInstaColumn")}
              </th>
              <th className="px-5 py-4 text-sm font-semibold text-slate-500">
                {t("appViewersColumn")}
              </th>
            </tr>
          </thead>
          <tbody>
            {resolvedRows.map((row) => (
              <tr
                key={row.feature}
                className="border-b border-slate-100 last:border-0"
              >
                <td className="px-5 py-4 text-sm font-medium text-slate-700">
                  {row.feature}
                </td>
                <td className="bg-indigo-50/60 px-5 py-4">
                  <span className="flex items-start gap-2 text-sm text-slate-900">
                    <Check
                      className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                      aria-hidden="true"
                    />
                    <span>
                      {row.feature === t("priceFeature") && showPricingLink ? (
                        <span className="inline-flex items-center gap-2">
                          {row.browser !== t("seePlans") && <span>{row.browser}</span>}
                          <Link
                            href={localizedPath(locale, "/pricing")}
                            className="font-semibold text-indigo-600 hover:text-indigo-700"
                          >
                            {t("seePlans")}
                          </Link>
                        </span>
                      ) : (
                        row.browser
                      )}
                    </span>
                  </span>
                </td>
                <td className="px-5 py-4">
                  <span className="flex items-start gap-2 text-sm text-slate-500">
                    <Minus
                      className="mt-0.5 h-4 w-4 shrink-0 text-slate-300"
                      aria-hidden="true"
                    />
                    {row.app}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
