import {
  User,
  BarChart3,
  LayoutGrid,
  ShieldCheck,
} from "lucide-react";
import { getTranslations } from "next-intl/server";

const FEATURE_KEYS = [
  { icon: User, titleKey: "profileOverviewTitle", descKey: "profileOverviewDesc" },
  { icon: BarChart3, titleKey: "followerCountsTitle", descKey: "followerCountsDesc" },
  { icon: LayoutGrid, titleKey: "recentPostsTitle", descKey: "recentPostsDesc" },
  { icon: ShieldCheck, titleKey: "noLoginTitle", descKey: "noLoginDesc" },
] as const;

export default async function FeatureCards({ freeTierEnabled = true }: { freeTierEnabled?: boolean } = {}) {
  const t = await getTranslations("featureCards");

  return (
    <section id="features" className="container-page py-14">
      <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
        {t("title")}
      </h2>
      <p className="mx-auto mt-3 max-w-xl text-center text-slate-600">
        {t("subtitle")}{freeTierEnabled ? t("subtitleFreeSuffix") : t("subtitlePaidSuffix")}
      </p>

      <div className="mt-10 grid gap-6 sm:grid-cols-2">
        {FEATURE_KEYS.map((feature) => {
          const Icon = feature.icon;
          return (
            <div
              key={feature.titleKey}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
            >
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="text-base font-semibold text-slate-900">
                {t(feature.titleKey)}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                {t(feature.descKey)}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
