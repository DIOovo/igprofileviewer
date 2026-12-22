import { describe, expect, it, vi } from "vitest";
import { createWorker } from "./runtime.mjs";

describe("ScanInsta Workers runtime", () => {
  it("translates trusted visitor metadata and preserves the original request body", async () => {
    const original = new Request("https://scaninsta.com/api/profile", {
      method: "POST",
      headers: {
        "cf-connecting-ip": "203.0.113.7",
        "cf-ipcountry": "US",
        "x-vercel-ip-country": "US",
        "x-forwarded-for": "203.0.113.8",
      },
      body: '{"input":"example"}',
    });
    const request = Object.assign(original, { cf: { country: "BR" } });
    const fetch = vi.fn(async (forwarded: Request) => {
      expect(forwarded.headers.get("x-vercel-forwarded-for")).toBe("203.0.113.7");
      expect(forwarded.headers.get("x-vercel-ip-country")).toBe("BR");
      expect(forwarded.headers.get("x-forwarded-for")).toBeNull();
      expect(await forwarded.text()).toBe('{"input":"example"}');
      return Response.json({ ok: true });
    });
    const response = await createWorker({ fetch }).fetch(request, { SCANINSTA_DEPLOYMENT_ENV: "production" }, {});
    expect(fetch).toHaveBeenCalledOnce();
    expect(response.headers.get("x-robots-tag")).toBeNull();
  });

  it("drops client-supplied fallback headers and adds noindex to preview responses", async () => {
    const request = new Request("https://preview.example/api/profile", {
      headers: {
        "x-vercel-forwarded-for": "203.0.113.8",
        "x-vercel-ip-country": "DE",
        "x-real-ip": "203.0.113.8",
      },
    });
    const fetch = vi.fn(async (forwarded: Request) => {
      expect(forwarded.headers.get("x-vercel-forwarded-for")).toBeNull();
      expect(forwarded.headers.get("x-vercel-ip-country")).toBeNull();
      expect(forwarded.headers.get("x-real-ip")).toBeNull();
      return new Response(null, { status: 301, headers: { Location: "/" } });
    });
    const response = await createWorker({ fetch }).fetch(request, { SCANINSTA_DEPLOYMENT_ENV: "preview" }, {});
    expect(response.status).toBe(301);
    expect(response.headers.get("location")).toBe("/");
    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });

  it.each([
    ["0 1 * * *", "/api/cron/profile-monitor"],
    ["17 3 * * *", "/api/cron/yearly-credit-grants"],
  ])("dispatches the %s schedule only in production", async (cron, path) => {
    const fetch = vi.fn(async (request: Request) => {
      expect(new URL(request.url).pathname).toBe(path);
      expect(request.headers.get("authorization")).toBe("Bearer test-secret");
      return Response.json({ ok: true });
    });
    const worker = createWorker({ fetch });
    await worker.scheduled({ cron }, { SCANINSTA_DEPLOYMENT_ENV: "preview" }, {});
    expect(fetch).not.toHaveBeenCalled();
    await worker.scheduled({ cron }, { SCANINSTA_DEPLOYMENT_ENV: "production", CRON_SECRET: "test-secret" }, {});
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("rejects an unconfigured schedule without calling the app", async () => {
    const fetch = vi.fn();
    const worker = createWorker({ fetch });

    await expect(worker.scheduled(
      { cron: "0 1 * * *" },
      { SCANINSTA_DEPLOYMENT_ENV: "production" },
      {},
    )).rejects.toThrow("ScanInsta cron authentication is missing");
    await expect(worker.scheduled(
      { cron: "15 2 * * *" },
      { SCANINSTA_DEPLOYMENT_ENV: "production", CRON_SECRET: "test-secret" },
      {},
    )).rejects.toThrow("Unexpected ScanInsta cron schedule");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("reports unsuccessful job responses to Cloudflare", async () => {
    const fetch = vi.fn(async () => new Response(null, { status: 503 }));
    const worker = createWorker({ fetch });

    await expect(worker.scheduled(
      { cron: "0 1 * * *" },
      { SCANINSTA_DEPLOYMENT_ENV: "production", CRON_SECRET: "test-secret" },
      {},
    )).rejects.toThrow("HTTP 503 for /api/cron/profile-monitor");
  });
});
