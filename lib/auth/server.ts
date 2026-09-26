import "server-only";

import { createNeonAuth, type NeonAuth } from "@neondatabase/auth/next/server";
import { NextRequest } from "next/server";
import { getNeonAuthConfig } from "./config";
import type { AuthUser } from "./types";

let authInstance: NeonAuth | null | undefined;

export function getNeonAuth(): NeonAuth | null {
  if (authInstance !== undefined) return authInstance;
  const config = getNeonAuthConfig();
  if (!config) {
    authInstance = null;
    return null;
  }
  authInstance = createNeonAuth(config);
  return authInstance;
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  const auth = getNeonAuth();
  if (!auth) return null;
  const { data, error } = await auth.getSession();
  if (error || !data?.user?.id) return null;
  return {
    providerUserId: String(data.user.id),
    email: typeof data.user.email === "string" ? data.user.email : null,
  };
}

/**
 * Sends a magic link by routing through the same Neon Auth proxy handler that
 * serves /api/auth/*. The server SDK method (auth.signIn.magicLink) forwards
 * an empty Origin header when the incoming request has none and is rejected by
 * Better Auth; the proxy handler falls back to the request URL origin, which
 * is the verified working path.
 */
export async function signInWithMagicLink(email: string, callbackURL: string, request: Request) {
  const auth = getNeonAuth();
  if (!auth) return { ok: false as const, reason: "configuration" as const };
  const headers = new Headers({ "content-type": "application/json" });
  for (const name of ["origin", "referer", "user-agent"] as const) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const proxyRequest = new NextRequest(new URL("/api/auth/sign-in/magic-link", request.url), {
    method: "POST",
    headers,
    body: JSON.stringify({ email, callbackURL }),
  });
  const response = await auth.handler().POST(proxyRequest, {
    params: Promise.resolve({ path: ["sign-in", "magic-link"] }),
  });
  return response.ok
    ? { ok: true as const }
    : { ok: false as const, reason: "provider" as const };
}

export async function signOut() {
  const auth = getNeonAuth();
  if (!auth) return { ok: false as const, reason: "configuration" as const };
  const { error } = await auth.signOut();
  return error
    ? { ok: false as const, reason: "provider" as const }
    : { ok: true as const };
}
