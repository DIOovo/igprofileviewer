import { getSiteBridgeSecret, SITE_BRIDGE_RESPONSE_HEADERS } from "@/lib/site-bridge/config";
import { dispatchBridgeOperation } from "@/lib/site-bridge/content";
import {
  claimNonce,
  failure,
  readRawBody,
  signedResponse,
  timestampExpired,
  verifySignature,
} from "@/lib/site-bridge/protocol";

function reject(status: 401 | 413, code: string, message: string): Response {
  return new Response(JSON.stringify({ ok: false, code, message }), {
    status,
    headers: SITE_BRIDGE_RESPONSE_HEADERS,
  });
}

async function dispatchBeforeTimeout(payload: unknown, signal: AbortSignal) {
  signal.throwIfAborted();
  let cancel: () => void = () => undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    cancel = () => reject(signal.reason);
    signal.addEventListener("abort", cancel, { once: true });
  });
  try {
    return await Promise.race([dispatchBridgeOperation(payload, signal), timeout]);
  } finally {
    signal.removeEventListener("abort", cancel);
  }
}

export async function POST(request: Request): Promise<Response> {
  const secret = getSiteBridgeSecret();
  const timestamp = request.headers.get("x-bridge-timestamp");
  const nonce = request.headers.get("x-bridge-nonce");
  const signature = request.headers.get("x-bridge-signature");
  if (!secret || !timestamp || !nonce || !signature) {
    return new Response(null, { status: 404, headers: SITE_BRIDGE_RESPONSE_HEADERS });
  }
  if (timestampExpired(timestamp)) {
    return reject(401, "expired", "The request timestamp is outside the five-minute window.");
  }

  const deadline = AbortSignal.timeout(18_000);
  let body: Buffer | null;
  try {
    body = await readRawBody(request, deadline);
  } catch {
    return reject(401, "bad_signature", "The request body could not be verified.");
  }
  if (body === null) return reject(413, "too_large", "The request body exceeds the Site Bridge size limit.");
  if (!verifySignature(secret, timestamp, nonce, signature, body)) {
    return reject(401, "bad_signature", "The request signature is invalid.");
  }

  try {
    if (!await claimNonce(nonce, deadline)) {
      return reject(401, "replayed", "The request nonce has already been used.");
    }

    let requestPayload: unknown;
    try {
      requestPayload = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(body));
    } catch {
      return signedResponse(secret, nonce, failure("bad_args", "The request body must be valid UTF-8 JSON."));
    }

    return signedResponse(secret, nonce, await dispatchBeforeTimeout(requestPayload, deadline));
  } catch {
    return signedResponse(secret, nonce, failure("server_error", "Site Bridge could not complete the request."));
  }
}
