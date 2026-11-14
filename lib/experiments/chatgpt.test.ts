import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createChatgptGrant, verifyChatgptGrant, requestChatgptGrant, isChatgptArrival, CHATGPT_COOKIE, isSafariArrival, requestOfferSource } from "./chatgpt";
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


it("recognizes Safari desktop/iPhone/iPad while excluding other browsers with a Safari token", () => {
  const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";
  const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
  for (const ua of [mac, iphone, iphone.replace("iPhone", "iPad")]) expect(isSafariArrival(ua)).toBe(true);
  for (const ua of [null, "", "Mozilla/5.0 AppleWebKit/537.36 Chrome/130.0 Safari/537.36", iphone + " CriOS/130.0", iphone + " FxiOS/130.0", iphone + " EdgiOS/130.0", iphone + " OPiOS/130.0", iphone + " GSA/130.0"]) expect(isSafariArrival(ua)).toBe(false);
});
it("signs source attribution without changing the single shared allowance identity", async () => {
  const grant = (await createChatgptGrant(Date.now(), "safari"))!;
  const req = new Request("https://scaninsta.com/api/profile", { headers: { cookie: `${CHATGPT_COOKIE}=${grant}` } });
  expect(await requestChatgptGrant(req)).toBeTruthy(); expect(await requestOfferSource(req)).toBe("safari");
  expect(await verifyChatgptGrant(grant.replace("safari", "chatgpt"))).toBeNull();
});

it("preserves already issued version-one ChatGPT enrollments", async () => {
  const { createHmac } = await import("node:crypto");
  const id = "00000000-0000-4000-8000-000000000123";
  const payload = `v1.${id}.${Math.floor(Date.now() / 1000) + 86400}`;
  const signature = createHmac("sha256", "test-signing-secret-at-least-32-characters").update(payload).digest("hex");
  expect(await verifyChatgptGrant(`${payload}.${signature}`)).toBe(id);
});
