import type { InstagramProfile } from "@/lib/types";
import { formatCount, formatFullCount } from "@/lib/format";

interface ProfileStatsProps {
  profile: InstagramProfile;
}

export default function ProfileStats({ profile }: ProfileStatsProps) {
  const stats = [
    { label: "Followers", value: profile.followers },
    { label: "Following", value: profile.following },
    { label: "Posts", value: profile.posts },
  ];

  return (
    <div className="grid grid-cols-3 divide-x divide-slate-100 rounded-xl border border-slate-100 bg-slate-50/70">
      {stats.map((stat) => (
        <div key={stat.label} className="px-3 py-3 text-center">
          <div
            className="text-xl font-bold text-slate-900"
            title={stat.value === null ? "Unavailable" : formatFullCount(stat.value)}
          >
            {stat.value === null ? "—" : formatCount(stat.value)}
          </div>
          <div className="text-xs font-medium text-slate-500">{stat.label}</div>
        </div>
      ))}
    </div>
  );
}
