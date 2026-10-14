import { Check } from "lucide-react";
import { getTranslations } from "next-intl/server";

const ITEM_KEYS = ["noLogin", "noPassword", "noInstall"] as const;

export default async function TrustBar() {
  const t = await getTranslations("trustBar");

  return (
    <ul className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm text-slate-500">
      {ITEM_KEYS.map((key) => (
        <li key={key} className="flex items-center gap-1.5">
          <Check className="h-4 w-4 text-emerald-500" aria-hidden="true" />
          <span>{t(key)}</span>
        </li>
      ))}
    </ul>
  );
}
