import "server-only";
import { eventId, pvuvEvent, visitorId } from "@/lib/pvuv/server";
import { CHATGPT_EXPERIMENT } from "./chatgpt";
export async function reportChatgptQuery(request: Request, requestId: string, tool: string, outcome: string) {
  const visitor = visitorId(request); if (!visitor) return;
  await pvuvEvent({ name: "gpt_free_query", id: eventId("gptquery", requestId), visitor_id: visitor, props: { experiment: CHATGPT_EXPERIMENT, variant: "three_free", tool, outcome } }).catch(() => false);
}
