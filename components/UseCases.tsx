import {
  Target,
  LineChart,
  Handshake,
  Newspaper,
} from "lucide-react";
import { getTranslations } from "next-intl/server";

const USE_CASE_KEYS = [
  { icon: Target, titleKey: "influencerVettingTitle", descKey: "influencerVettingDesc" },
  { icon: LineChart, titleKey: "competitorResearchTitle", descKey: "competitorResearchDesc" },
  { icon: Handshake, titleKey: "brandPartnershipTitle", descKey: "brandPartnershipDesc" },
  { icon: Newspaper, titleKey: "mediaPRTitle", descKey: "mediaPRDesc" },
] as const;

export default async function UseCases() {
  const t = await getTranslations("useCases");

  return (
    <section className="container-page py-14">
      <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
        {t("title")}
      </h2>
      <p className="mx-auto mt-3 max-w-xl text-center text-slate-600">
        {t("subtitle")}
      </p>

      <div className="mt-10 grid gap-6 sm:grid-cols-2">
        {USE_CASE_KEYS.map((useCase) => {
          const Icon = useCase.icon;
          return (
            <div
              key={useCase.titleKey}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
            >
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg bg-violet-50 text-violet-600">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="text-base font-semibold text-slate-900">
                {t(useCase.titleKey)}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                {t(useCase.descKey)}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
