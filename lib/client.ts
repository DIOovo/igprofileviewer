import type { ProfileResponse, ViewerBillingMode } from "./types";
import type { PaymentMethod } from "./entitlements/payment-method";

/**
 * Client-side helper that talks to our internal API route only.
 * The browser never calls SocialCrawl directly and no third-party
 * secret is exposed.
 */
export async function fetchProfile(
  input: string,
  turnstileToken: string,
  billingMode: ViewerBillingMode = "credits",
  paymentMethod: PaymentMethod = "credits",
  operationId?: string,
): Promise<ProfileResponse & { feedbackRequestId?: string }> {
  return requestProfile({
    input,
    turnstileToken,
    billingMode,
    paymentMethod: billingMode === "free" ? undefined : paymentMethod,
    operationId,
  });
}

export function fetchProfilePreview(input: string, turnstileToken: string) {
  return requestProfile({ input, turnstileToken, billingMode: "free", cacheOnly: true });
}

async function requestProfile(
  body: Record<string, string | boolean | undefined>,
): Promise<ProfileResponse & { feedbackRequestId?: string }> {
  const res = await fetch("/api/profile", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const data = (await res.json().catch(() => null)) as ProfileResponse | null;
  if (data && typeof data === "object" && "ok" in data) {
    const feedbackRequestId = res.headers.get("X-Lookup-Feedback-Id");
    return feedbackRequestId ? { ...data, feedbackRequestId } : data;
  }

  if (!res.ok || !data) {
    return {
      ok: false,
      error: { code: "NETWORK", message: "Something went wrong." },
    };
  }
  return data;
}
