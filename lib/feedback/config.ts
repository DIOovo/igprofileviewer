import "server-only";
import { createHmac } from "node:crypto";

export function feedbackSecret() {
  const secret = (process.env.ENTITLEMENT_HASH_SECRET?.trim() || process.env.TURNSTILE_SECRET_KEY?.trim());
  return process.env.LOOKUP_FEEDBACK_ENABLED === "true" && secret ? secret : null;
}

export function feedbackActor(kind: "account" | "guest", id: string, secret: string) {
  return createHmac("sha256", secret).update(`lookup-feedback:${kind}:${id}`).digest("hex");
}

export function withLookupFeedback<T extends Response>(response: T, requestId: string): T {
  if (feedbackSecret()) response.headers.set("X-Lookup-Feedback-Id", requestId);
  return response;
}
