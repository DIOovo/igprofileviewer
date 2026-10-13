import { Check, Minus } from "lucide-react";
import Link from "next/link";

const DEFAULT_ROWS = [
  {
    feature: "Install",
    browser: "Nothing — runs in your browser",
    app: "Typically downloaded from an app store",
  },
  {
    feature: "Login required",
    browser: "Never",
    app: "Often asks you to sign in",
  },
  {
    feature: "Private accounts",
    browser: "We don't pretend — public accounts only",
    app: "Varies by app and often unclear",
  },
  {
    feature: "Price",
    browser: "Free tier",
    app: "Free or paid",
  },
];

export default function ComparisonTable({
  title = "No app to install — it runs in your browser",
  description = "A browser-based viewer keeps things simple compared to app-style Instagram profile viewers.",
  rows = DEFAULT_ROWS,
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
  const resolvedRows = freeTierEnabled
    ? rows
    : rows.map((r) =>
        r.feature === "Price" ? { ...r, browser: "See plans" } : r,
      );
  return (
    <section data-section={dataSection} className="container-page py-14">
      <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
        {title}
      </h2>
      {description ? <p className="mx-auto mt-3 max-w-xl text-center text-slate-600">{description}</p> : null}

      <div className="mt-10 overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full min-w-[560px] border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200">
              <th className="px-5 py-4 text-sm font-semibold text-slate-500">
                Feature
              </th>
              <th className="bg-indigo-50/60 px-5 py-4 text-sm font-semibold text-slate-900">
                ScanInsta
              </th>
              <th className="px-5 py-4 text-sm font-semibold text-slate-500">
                App viewers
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
                      {row.feature === "Price" && showPricingLink ? (
                        <span className="inline-flex items-center gap-2">
                          <span>{row.browser}</span>
                          <Link
                            href="/pricing"
                            className="font-semibold text-indigo-600 hover:text-indigo-700"
                          >
                            See plans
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
