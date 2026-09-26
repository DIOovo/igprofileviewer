import { NextResponse, type NextRequest } from "next/server";
import { getNeonAuth } from "@/lib/auth/server";
import { NO_STORE_HEADERS } from "@/lib/security/response-headers";

interface RouteContext {
  params: Promise<{ path: string[] }>;
}

async function handle(
  method: "GET" | "POST" | "PUT" | "DELETE" | "PATCH",
  request: NextRequest,
  context: RouteContext,
) {
  const auth = getNeonAuth();
  if (!auth) {
    return NextResponse.json(
      { error: { code: "CONFIGURATION_ERROR", message: "Authentication is not configured." } },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }
  return auth.handler()[method](request, context);
}

export const GET = (request: NextRequest, context: RouteContext) => handle("GET", request, context);
export const POST = (request: NextRequest, context: RouteContext) => handle("POST", request, context);
export const PUT = (request: NextRequest, context: RouteContext) => handle("PUT", request, context);
export const DELETE = (request: NextRequest, context: RouteContext) => handle("DELETE", request, context);
export const PATCH = (request: NextRequest, context: RouteContext) => handle("PATCH", request, context);
