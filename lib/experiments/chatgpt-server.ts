import "server-only";
import { hasInternalAnalyticsCookie } from "@/lib/analytics/internal";
import { eventId, pvuvEvent, visitorId } from "@/lib/pvuv/server";
import { CHATGPT_EXPERIMENT, requestOfferSource } from "./chatgpt";
export async function reportChatgptQuery(request: Request, requestId: string, tool: string, outcome: string) {
  const visitor = visitorId(request); if (!visitor) return;
  await pvuvEvent({ name: "gpt_free_query", id: eventId("gptquery", requestId), visitor_id: visitor, props: { experiment: CHATGPT_EXPERIMENT, variant: "three_free", offer_source: await requestOfferSource(request) ?? "chatgpt", tool, outcome } }).catch(() => false);
}

export async function reportChromeProfileQuery(request: Request, requestId: string, outcome: string, providerCredits: number | null) {
  const visitor = visitorId(request);
  if (!visitor || hasInternalAnalyticsCookie(request)) return;
  await pvuvEvent({
    name: "chrome_profile_free_query",
    id: eventId("chromeprofile", requestId),
    visitor_id: visitor,
    props: {
      tool: "profile",
      offer_source: "chrome",
      outcome,
      ...(providerCredits === null ? {} : { provider_credits_used: providerCredits }),
    },
  }).catch(() => false);
}
