import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { SITE_BRIDGE_RESPONSE_HEADERS } from "./config";

export const MAX_REQUEST_BYTES = 8 * 1024 * 1024;
const MAX_REPLY_BYTES = 2 * 1024 * 1024;
const TIMESTAMP_WINDOW_MS = 5 * 60 * 1000;
const NONCE_TTL_SECONDS = 15 * 60;
const NONCE_PATTERN = /^[A-Za-z0-9_-]{16,64}$/;
const SIGNATURE_PATTERN = /^[a-f0-9]{64}$/;

type BusinessError =
  | "unknown_op" | "bad_args" | "bad_field" | "unknown_type" | "not_supported"
  | "rev_required" | "not_found" | "stale" | "slug_taken" | "in_use" | "not_test"
  | "too_large" | "forbidden" | "server_error";

export type BridgeReply =
  | { ok: true; data: object }
  | { ok: false; code: BusinessError; message: string };

export function failure(code: BusinessError, message: string): BridgeReply {
  return { ok: false, code, message };
}

export function sha256(bytes: string | Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export function requestSignature(secret: string, timestamp: string, nonce: string, body: Uint8Array): string {
  return createHmac("sha256", secret)
    .update(`v1\n${timestamp}\n${nonce}\n${sha256(body)}`)
    .digest("hex");
}

export function replySignature(secret: string, nonce: string, body: string): string {
  return createHmac("sha256", secret)
    .update(`v1r\n${nonce}\n${sha256(body)}`)
    .digest("hex");
}

export function timestampExpired(timestamp: string, now = Date.now()): boolean {
  const milliseconds = Number(timestamp);
  return !/^\d+$/.test(timestamp) || !Number.isSafeInteger(milliseconds)
    || Math.abs(now - milliseconds) > TIMESTAMP_WINDOW_MS;
}

export function verifySignature(secret: string, timestamp: string, nonce: string, signature: string, body: Uint8Array): boolean {
  if (!NONCE_PATTERN.test(nonce) || !SIGNATURE_PATTERN.test(signature)) return false;
  const expected = requestSignature(secret, timestamp, nonce, body);
  return timingSafeEqual(Buffer.from(signature, "hex"), Buffer.from(expected, "hex"));
}

// Bound the actual stream even when Content-Length is absent or misleading.
export async function readRawBody(request: Request, signal: AbortSignal): Promise<Buffer | null> {
  if (Number(request.headers.get("content-length")) > MAX_REQUEST_BYTES) return null;
  signal.throwIfAborted();
  if (!request.body) return Buffer.alloc(0);
  const reader = request.body.getReader();
  const abort = () => { void reader.cancel().catch(() => undefined); };
  signal.addEventListener("abort", abort, { once: true });

  try {
    const chunks: Uint8Array[] = [];
    let length = 0;
    for (;;) {
      const { done, value } = await reader.read();
      signal.throwIfAborted();
      if (done) return Buffer.concat(chunks, length);
      length += value.byteLength;
      if (length > MAX_REQUEST_BYTES) {
        abort();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    signal.removeEventListener("abort", abort);
    reader.releaseLock();
  }
}

export async function claimNonce(nonce: string, signal: AbortSignal): Promise<boolean> {
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  if (!url || !token) throw new Error("Site Bridge replay store is unavailable.");

  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(["SET", `site-bridge:v1:nonce:${nonce}`, "1", "NX", "EX", NONCE_TTL_SECONDS]),
    cache: "no-store",
    signal,
  });
  if (!response.ok) throw new Error("Site Bridge replay store request failed.");
  const data = await response.json() as { result?: unknown; error?: unknown };
  if (data.error || (data.result !== "OK" && data.result !== null)) {
    throw new Error("Site Bridge replay store returned an invalid result.");
  }
  return data.result === "OK";
}

export function signedResponse(secret: string, nonce: string, reply: BridgeReply): Response {
  const json = JSON.stringify(reply);
  const body = Buffer.byteLength(json) <= MAX_REPLY_BYTES
    ? json
    : JSON.stringify(failure("too_large", "The reply exceeds the Site Bridge size limit."));
  return new Response(body, {
    headers: {
      ...SITE_BRIDGE_RESPONSE_HEADERS,
      "x-bridge-signature": replySignature(secret, nonce, body),
    },
  });
}
