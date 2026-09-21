import type { ProfileResponse } from "./types";

/**
 * Client-side helper that talks to our internal API route only.
 * The browser never calls SocialCrawl directly and no third-party
 * secret is exposed.
 */
export async function fetchProfile(
  input: string,
  turnstileToken: string,
  turnstileUnavailable = false,
): Promise<ProfileResponse> {
  const res = await fetch("/api/profile", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ input, turnstileToken, turnstileUnavailable }),
    cache: "no-store",
  });
  const data = (await res.json().catch(() => null)) as ProfileResponse | null;
  if (data && typeof data === "object" && "ok" in data) return data;

  if (!res.ok || !data) {
    return {
      ok: false,
      error: { code: "NETWORK", message: "Something went wrong." },
    };
  }
  return data;
}
