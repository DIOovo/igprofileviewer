import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createChatgptGrant, verifyChatgptGrant, requestChatgptGrant, isChatgptArrival, CHATGPT_COOKIE } from "./chatgpt";
beforeEach(() => { vi.stubEnv("CHATGPT_FREE_EXPERIMENT_ENABLED", "true"); vi.stubEnv("CHATGPT_OFFER_SECRET", "test-signing-secret-at-least-32-characters"); });
afterEach(() => vi.unstubAllEnvs());
describe("ChatGPT source enrollment", () => {
  it("recognizes explicit tags and exact GPT referrer hosts, not lookalike or internal referrers", () => {
    expect(isChatgptArrival("https://scaninsta.com/?utm_source=chatgpt.com", null)).toBe(true);
    expect(isChatgptArrival("https://scaninsta.com/de", "https://chatgpt.com/c/123")).toBe(true);
    expect(isChatgptArrival("https://scaninsta.com/", "https://chat.openai.com/")).toBe(true);
    for (const ref of ["https://chatgpt.com.attacker.test", "https://fakechatgpt.com", "http://chatgpt.com", "https://scaninsta.com/"]) expect(isChatgptArrival("https://scaninsta.com/", ref)).toBe(false);
  });
  it("issues a stable opaque ID, rejects tampering and expiration, and fails closed when disabled", async () => {
    const now = Date.now(); const grant = (await createChatgptGrant(now))!;
    const id = await verifyChatgptGrant(grant, now); expect(id).toMatch(/^[a-f0-9-]{36}$/);
    expect(await verifyChatgptGrant(grant, now + 86400_000)).toBe(id);
    expect(await verifyChatgptGrant(grant.slice(0, -1) + (grant.endsWith("0") ? "1" : "0"), now)).toBeNull();
    expect(await verifyChatgptGrant(grant, now + 31 * 86400_000)).toBeNull();
    vi.stubEnv("CHATGPT_FREE_EXPERIMENT_ENABLED", "false"); expect(await verifyChatgptGrant(grant, now)).toBeNull(); expect(await createChatgptGrant()).toBeNull();
  });
  it("takes entitlement only from a signed HttpOnly cookie, never a query parameter or body", async () => {
    const grant = (await createChatgptGrant())!;
    expect(await requestChatgptGrant(new Request('https://scaninsta.com/api/profile?utm_source=chatgpt.com'))).toBeNull();
    const req = new Request('https://scaninsta.com/api/profile', { headers: { cookie: `${CHATGPT_COOKIE}=${grant}` } });
    expect(await requestChatgptGrant(req)).toBeTruthy();
  });
});
