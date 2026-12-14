import "server-only";

import { notFound } from "next/navigation";
import { getNeonAuth } from "@/lib/auth/server";
import { feedbackSecret } from "./config";

type AdminAccess =
  | { status: "allowed"; email: string }
  | { status: "signed_out" | "denied" };

export async function getVerifiedAdminAccess(...allowed: (string | undefined)[]): Promise<AdminAccess> {
  const admins = allowed.map((list) => list ?? "")
    .flatMap((list) => list.split(","))
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  const auth = getNeonAuth();
  if (!admins.length || !auth) return { status: "denied" };

  const session = await auth.getSession();
  const user = session?.data?.user;
  if (!user) return { status: "signed_out" };
  const email = user.email?.toLowerCase();
  if (session?.error || !user.emailVerified || !email || !admins.includes(email)) return { status: "denied" };
  return { status: "allowed", email };
}

export async function requireVerifiedAdmin(...allowed: (string | undefined)[]) {
  const access = await getVerifiedAdminAccess(...allowed);
  if (access.status !== "allowed") notFound();
  return access.email;
}

export async function requireLookupFeedbackAdmin() {
  if (!feedbackSecret()) notFound();
  return requireVerifiedAdmin(process.env.ADMIN_EMAILS, process.env.LOOKUP_FEEDBACK_ADMIN_EMAILS);
}
