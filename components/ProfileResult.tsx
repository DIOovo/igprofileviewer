import { BadgeCheck } from "lucide-react";
import type { InstagramProfile } from "@/lib/types";
import ProfileStats from "./ProfileStats";
import RecentPostsGrid from "./RecentPostsGrid";
import ProfileAvatar from "./ProfileAvatar";
import { getTranslations, getLocale } from "next-intl/server";

interface ProfileResultProps {
  profile: InstagramProfile;
}

export default async function ProfileResult({ profile }: ProfileResultProps) {
  const [t, locale] = await Promise.all([
    getTranslations("profileResult"),
    getLocale(),
  ]);

  const fetchedAt = new Date(profile.fetchedAt);
  const updatedLabel = Number.isNaN(fetchedAt.getTime())
    ? null
      : new Intl.DateTimeFormat(locale, {
        dateStyle: "medium",
        timeZone: "UTC",
      }).format(fetchedAt);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col items-center gap-6 text-center sm:flex-row sm:items-start sm:text-left">
          <ProfileAvatar username={profile.username} url={profile.avatarUrl} />

          <div className="w-full flex-1 space-y-4">
            <div>
              <div className="flex items-center justify-center gap-2 sm:justify-start">
                <h3 className="text-xl font-bold text-slate-900">
                  @{profile.username}
                </h3>
                {profile.isVerified === true ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-600">
                    <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    {t("verified")}
                  </span>
                ) : null}
              </div>
              {profile.fullName ? (
                <p className="mt-1 text-sm font-medium text-slate-500">
                  {profile.fullName}
                </p>
              ) : null}
            </div>

            {profile.bio ? (
              <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700">
                {profile.bio}
              </p>
            ) : null}

            <ProfileStats profile={profile} />

            <p className="text-xs text-slate-400">
              {t("latestData")}
              {updatedLabel ? t("updated", { date: updatedLabel }) : ""}
            </p>
          </div>
        </div>
      </div>

      <RecentPostsGrid
        posts={profile.recentPosts}
        status={profile.recentPostsStatus}
        username={profile.username}
      />
    </div>
  );
}
