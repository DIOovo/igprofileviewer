import { Globe, ShieldCheck, Zap, Briefcase } from "lucide-react";
import { getTranslations } from "next-intl/server";

const POINT_KEYS = [
  { icon: Globe, titleKey: "noAppTitle", descKey: "noAppDesc" },
  { icon: ShieldCheck, titleKey: "publicDataTitle", descKey: "publicDataDesc" },
  { icon: Zap, titleKey: "freeToStartTitle", descKey: "freeToStartDesc" },
  { icon: Briefcase, titleKey: "builtForResearchTitle", descKey: "builtForResearchDesc" },
] as const;

export default async function WhyChooseUs({ freeTierEnabled = true }: { freeTierEnabled?: boolean } = {}) {
  const t = await getTranslations("whyChooseUs");
  const points = freeTierEnabled
    ? POINT_KEYS
    : POINT_KEYS.filter((p) => p.titleKey !== "freeToStartTitle");

  return (
    <section className="container-page py-14">
      <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
        {t("title")}
      </h2>
      <p className="mx-auto mt-3 max-w-xl text-center text-slate-600">
        {t("subtitle")}
      </p>

      <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {points.map((point) => {
          const Icon = point.icon;
          return (
            <div
              key={point.titleKey}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
            >
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="text-base font-semibold text-slate-900">
                {t(point.titleKey)}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                {t(point.descKey)}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
