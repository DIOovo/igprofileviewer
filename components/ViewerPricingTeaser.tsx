import Link from "next/link";
import { useTranslations } from "next-intl";

export default function ViewerPricingTeaser({ section }: { section: string }) {
  const tHero = useTranslations("heroSearch");
  const tCta = useTranslations("bottomCTA");

  return (
    <div className="mt-3">
      <p className="text-xs font-semibold text-slate-600">{tHero("freePlanSummary")}</p>
      <Link
        href="/pricing"
        data-plausible-click="pricing_teaser_click"
        data-plausible-section={section}
        className="mt-2 inline-block text-xs font-semibold text-indigo-600 hover:underline"
      >
        {tCta("seePricing")}
      </Link>
    </div>
  );
}
