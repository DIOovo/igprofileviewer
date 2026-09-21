import ProfileResult from "./ProfileResult";
import { createProfileCacheFromEnv } from "@/lib/profile/cache";
import { getProfileWithCache } from "@/lib/profile/service";
import { fetchSocialCrawlProfile } from "@/lib/profile/socialcrawl";
import { normalizeInstagramUsername } from "@/lib/profile/username";

const EXAMPLE_USERNAME = normalizeInstagramUsername("nasa");

export default async function ProfileExample() {
  const cache = createProfileCacheFromEnv();
  if (!cache || !EXAMPLE_USERNAME) {
    console.warn("Example profile unavailable", { code: "CONFIGURATION_ERROR" });
    return <p className="text-sm text-slate-500">Example temporarily unavailable.</p>;
  }

  try {
    const result = await getProfileWithCache(EXAMPLE_USERNAME, {
      cache,
      fetchProfile: (username, generation, cachedAbout) =>
        fetchSocialCrawlProfile(username, generation, {}, cachedAbout),
      onCacheEvent: (cacheEvent) => {
        console.info("Example profile cache", { cacheEvent });
      },
    });
    if (!result.ok) {
      console.warn("Example profile unavailable", { code: result.error.code });
      return <p className="text-sm text-slate-500">Example temporarily unavailable.</p>;
    }

    return (
      <>
        <ProfileResult profile={result.profile} />
        <p className="mt-4 text-center text-sm text-slate-500">
          Example output for a public profile.
        </p>
      </>
    );
  } catch {
    console.warn("Example profile unavailable", { code: "INTERNAL" });
    return <p className="text-sm text-slate-500">Example temporarily unavailable.</p>;
  }
}
