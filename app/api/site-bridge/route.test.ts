import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { blogPosts } from "@/lib/blog";
import { MAX_REQUEST_BYTES, replySignature, requestSignature, signedResponse } from "@/lib/site-bridge/protocol";
import { POST } from "./route";

const path = "https://scaninsta.com/api/site-bridge";
const secret = "k".repeat(64);
const now = 1766000000000;
const sampleNonce = "abcdef0123456789abcdef";
let nonceNumber = 0;

function signedRequest(op: string, input: unknown, timestamp = now, nonce = `bridge-test-nonce-${++nonceNumber}`) {
  const body = JSON.stringify({ op, input });
  const headers = new Headers({
    "x-bridge-timestamp": String(timestamp),
    "x-bridge-nonce": nonce,
    "x-bridge-signature": requestSignature(secret, String(timestamp), nonce, Buffer.from(body)),
  });
  return new Request(path, { method: "POST", headers, body });
}

async function readSigned(request: Request) {
  const response = await POST(request);
  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toBe("application/json");
  expect(response.headers.get("cache-control")).toBe("no-store");
  const body = await response.text();
  expect(response.headers.get("x-bridge-signature"))
    .toBe(replySignature(secret, request.headers.get("x-bridge-nonce")!, body));
  return JSON.parse(body);
}

describe("Site Bridge v1", () => {
  const redis = vi.fn();

  beforeEach(() => {
    vi.spyOn(Date, "now").mockReturnValue(now);
    vi.stubEnv("SITE_BRIDGE_SECRET", secret);
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example.test");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "test-token");
    redis.mockReset();
    redis.mockImplementation(async () => Response.json({ result: "OK" }));
    vi.stubGlobal("fetch", redis);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("matches both published protocol vectors", () => {
    expect(requestSignature(secret, String(now), sampleNonce, Buffer.from('{"op":"manifest","input":{}}')))
      .toBe("485ac2a9efd9b7b93da82085a50ed4eb1514a4b44fbe32a9b1bb6adee83d53f4");
    expect(replySignature(secret, sampleNonce, '{"ok":true,"data":{}}'))
      .toBe("44dc89d21cde6c871fdeab03d1940958c75e8bde7f7094f13e3067ceeb627ed4");
  });

  it("returns an unsigned 404 with no secret or any missing header", async () => {
    for (const header of ["x-bridge-timestamp", "x-bridge-nonce", "x-bridge-signature"]) {
      const request = signedRequest("manifest", {});
      request.headers.delete(header);
      const response = await POST(request);
      expect(response.status).toBe(404);
      expect(response.headers.get("x-bridge-signature")).toBeNull();
      expect(response.headers.get("cache-control")).toBe("no-store");
    }
    vi.stubEnv("SITE_BRIDGE_SECRET", "");
    expect((await POST(signedRequest("manifest", {}))).status).toBe(404);
    expect(redis).not.toHaveBeenCalled();
  });

  it("checks both clock directions before the signature or nonce store", async () => {
    for (const timestamp of [now - 300001, now + 300001]) {
      const request = signedRequest("manifest", {}, timestamp);
      request.headers.set("x-bridge-signature", "0".repeat(64));
      const response = await POST(request);
      expect(response.status).toBe(401);
      expect(response.headers.get("x-bridge-signature")).toBeNull();
      expect(await response.json()).toMatchObject({ code: "expired" });
    }
    expect(redis).not.toHaveBeenCalled();
  });

  it("compares the original bytes and rejects incorrect signatures before touching Redis", async () => {
    const request = signedRequest("manifest", {});
    const changed = new Request(path, { method: "POST", headers: request.headers, body: '{"op": "manifest","input":{}}' });
    const rejected = await POST(changed);
    expect(rejected.status).toBe(401);
    expect(await rejected.json()).toMatchObject({ code: "bad_signature" });
    expect(rejected.headers.get("x-bridge-signature")).toBeNull();
    expect(redis).not.toHaveBeenCalled();

    const raw = '{ "input": {}, "op": "manifest" }';
    const accepted = new Request(path, {
      method: "POST",
      body: raw,
      headers: {
        "x-bridge-timestamp": String(now),
        "x-bridge-nonce": sampleNonce,
        "x-bridge-signature": requestSignature(secret, String(now), sampleNonce, Buffer.from(raw)),
      },
    });
    expect((await readSigned(accepted)).data.bridge_version).toBe("1.0.0");
  });

  it("enforces the limit with either a declared length or a streamed body", async () => {
    const request = signedRequest("manifest", {});
    request.headers.set("content-length", String(MAX_REQUEST_BYTES + 1));
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(MAX_REQUEST_BYTES));
        controller.enqueue(new Uint8Array(1));
        controller.close();
      },
    });
    const streamed = new Request(path, {
      method: "POST",
      headers: signedRequest("manifest", {}).headers,
      body: stream,
      duplex: "half",
    } as RequestInit);
    for (const input of [request, streamed]) {
      const response = await POST(input);
      expect(response.status).toBe(413);
      expect(response.headers.get("x-bridge-signature")).toBeNull();
    }
    expect(redis).not.toHaveBeenCalled();
  });

  it("claims the nonce with one atomic shared-store request and rejects a replay", async () => {
    redis.mockImplementationOnce(async () => Response.json({ result: "OK" }));
    redis.mockImplementationOnce(async () => Response.json({ result: null }));
    const results = await Promise.all([
      POST(signedRequest("manifest", {}, now, sampleNonce)),
      POST(signedRequest("manifest", {}, now, sampleNonce)),
    ]);
    const good = results.find((result) => result.status === 200);
    const replay = results.find((result) => result.status === 401);
    expect(good?.headers.get("x-bridge-signature")).toBeTruthy();
    expect(replay?.headers.get("x-bridge-signature")).toBeNull();
    expect(await replay?.json()).toMatchObject({ code: "replayed" });
    expect(redis).toHaveBeenCalledTimes(2);
    for (const [, options] of redis.mock.calls) {
      expect(JSON.parse(options.body)).toEqual(["SET", `site-bridge:v1:nonce:${sampleNonce}`, "1", "NX", "EX", 900]);
    }
  });

  it("fails closed with a signed server_error if the replay store fails", async () => {
    redis.mockRejectedValueOnce(new Error("backend details"));
    const result = await readSigned(signedRequest("manifest", {}));
    expect(result).toEqual({ ok: false, code: "server_error", message: "Site Bridge could not complete the request." });
  });

  it("reports only the real read-only capabilities and signs validation errors", async () => {
    const manifest = await readSigned(signedRequest("manifest", {}));
    expect(manifest.data).toMatchObject({
      protocol: 1, bridge_version: "1.0.0",
      languages: ["en", "de", "fr", "pt-br", "es"],
      types: [{ type: "post", content_format: "html", ops: ["list", "get"], statuses: ["published"] }],
      site_info: { ops: ["get"] }, cache_purge: false, test_cleanup: false,
    });
    expect(Object.values(manifest.data.types[0].fields)).toEqual(
      expect.arrayContaining([expect.objectContaining({ type: "long_text", writable: false })]),
    );
    expect((await readSigned(signedRequest("manifest", []))).code).toBe("bad_args");
    expect((await readSigned(signedRequest("unrecognized", {}))).code).toBe("unknown_op");

    for (const op of ["content_create", "content_update", "content_trash", "content_restore", "content_purge_test", "site_update", "cache_purge"]) {
      expect((await readSigned(signedRequest(op, {}))).code).toBe("not_supported");
    }
  });

  it("paginates in slug order and uses the same revision as a complete HTML read", async () => {
    const ids: string[] = [];
    let cursor: string | null = null;
    do {
      const { data } = await readSigned(signedRequest("content_list", {
        type: "post", limit: 2, ...(cursor === null ? {} : { cursor }),
      }));
      for (const item of data.items) {
        expect(item).not.toHaveProperty("content");
        const get = await readSigned(signedRequest("content_get", { type: "post", id: item.id }));
        expect(get.data.rev).toBe(item.rev);
        expect(get.data.content).toMatch(/^<p(?: class="mt-3")?>.+<\/p>/);
        expect(get.data.content).toContain("<h2");
        ids.push(item.id);
      }
      cursor = data.next_cursor;
    } while (cursor !== null);

    expect(ids).toEqual(blogPosts.map((post) => post.slug).sort());
    const bySlug = await readSigned(signedRequest("content_get", { type: "post", slug: ids[0] }));
    expect(bySlug.data.id).toBe(ids[0]);
    expect((await readSigned(signedRequest("content_get", { type: "post", id: `${ids[0]}extra` }))).code).toBe("not_found");

    const site = await readSigned(signedRequest("site_get", {}));
    expect(Object.keys(site.data).sort()).toEqual(["description", "rev", "title"]);
    expect((await readSigned(signedRequest("site_get", {}))).data.rev).toBe(site.data.rev);
  });

  it("treats search literally and validates every supplied filter", async () => {
    for (const search of ["%", "_"]) {
      const result = await readSigned(signedRequest("content_list", { type: "post", search }));
      expect(result.data).toEqual({ items: [], next_cursor: null, total: 0 });
    }
    for (const filter of [{ language: "en" }, { status: "draft" }, { cursor: [] }, { limit: 0 }, { tag: "test" }]) {
      const result = await readSigned(signedRequest("content_list", { type: "post", ...filter }));
      expect(result.code).toBe("bad_args");
    }
    const trash = await readSigned(signedRequest("content_list", { type: "post", status: "trash" }));
    expect(trash.data.items).toEqual([]);
    const oversizedLimit = await readSigned(signedRequest("content_list", { type: "post", limit: 1000 }));
    expect(oversizedLimit.data.items.length).toBe(Math.min(100, blogPosts.length));
    expect((await readSigned(signedRequest("content_list", { type: "page" }))).code).toBe("unknown_type");
  });

  it("signs the final size-limit error, measuring UTF-8 bytes", async () => {
    const response = signedResponse(secret, sampleNonce, { ok: true, data: { content: "文".repeat(700_000) } });
    const body = await response.text();
    expect(JSON.parse(body)).toMatchObject({ ok: false, code: "too_large" });
    expect(response.headers.get("x-bridge-signature")).toBe(replySignature(secret, sampleNonce, body));
  });
});
