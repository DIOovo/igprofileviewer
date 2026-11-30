"use client";

import { CirclePlay, CircleUserRound, ImageIcon, Layers3, MessageCircle } from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { localizedPath } from "@/lib/auth/paths";
import { isNavigationLinkVisible } from "@/lib/i18n/published-pages";

export type ToolNavigationKey = "profile" | "story" | "post" | "comments" | "highlights" | "tracker";

const TOOLS = [
  { key: "profile", href: "/", labelKey: "profileViewer", Icon: CircleUserRound },
  { key: "story", href: "/anonymous-story-viewer", labelKey: "anonymousStoryViewer", Icon: CirclePlay },
  { key: "post", href: "/post-viewer", labelKey: "postViewer", Icon: ImageIcon },
  { key: "comments", href: "/comment-viewer", labelKey: "commentViewer", Icon: MessageCircle },
  { key: "highlights", href: "/highlights-viewer", labelKey: "highlightsViewer", Icon: Layers3 },
  { key: "tracker", href: "/follower-tracker", labelKey: "followerTracker", Icon: CircleUserRound },
] as const;

export default function ToolNavigation({ active }: { active: ToolNavigationKey }) {
  const t = useTranslations("nav");
  const locale = useLocale();
  const tools = TOOLS.filter(({ href }) => isNavigationLinkVisible(locale, href));

  return (
    <nav aria-label={t("menu")} className={`mx-auto grid max-w-5xl grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 ${locale === "es" ? "" : "lg:grid-cols-6"}`}>
      {tools.map(({ key, href, labelKey, Icon }) => {
        const selected = key === active;
        return (
          <Link
            key={key}
            href={localizedPath(locale, href)}
            data-plausible-click={`tool_nav_${key}`}
            data-plausible-section="tool_navigation"
            aria-current={selected ? "page" : undefined}
            className={`flex min-h-14 items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold leading-4 transition-colors sm:text-sm ${
              selected
                ? "bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-200"
                : "bg-slate-50 text-slate-700 ring-1 ring-inset ring-slate-200 hover:bg-white hover:text-indigo-700"
            }`}
          >
            <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span className="min-w-0 break-words">{t(labelKey)}</span>
          </Link>
        );
      })}
    </nav>
  );
}
