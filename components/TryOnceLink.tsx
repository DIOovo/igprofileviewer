import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { localizedPath } from "@/lib/auth/paths";
import { formatBillingPrice, type Currency } from "@/lib/currency";

const TOOL_RETURN_PATHS = {
  "/": "/",
  "/post-viewer": "/post-viewer",
  "/highlights-viewer": "/highlights-viewer",
  "/anonymous-story-viewer": "/anonymous-story-viewer",
} as const;

type ToolReturnPath = keyof typeof TOOL_RETURN_PATHS;

export default async function TryOnceLink({
  locale,
  currency,
  toolPath,
  className,
}: {
  locale: string;
  currency: Currency;
  toolPath: ToolReturnPath;
  className?: string;
}) {
  const t = await getTranslations("oneTimePass");
  const returnTo = localizedPath(locale, toolPath);
  const href = `${localizedPath(locale, "/pricing")}?returnTo=${encodeURIComponent(returnTo)}#one-time-pass`;

  return (
    <Link href={href} className={className}>
      {t("tryOnce", { price: formatBillingPrice("pass_1", currency) })}
    </Link>
  );
}