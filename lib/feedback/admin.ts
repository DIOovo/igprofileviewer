import "server-only";

import { notFound } from "next/navigation";
import { getNeonAuth } from "@/lib/auth/server";
import { feedbackSecret } from "./config";

export async function requireVerifiedAdmin(...allowed: (string | undefined)[]) {
  const admins = allowed.map((list) => list ?? "")
    .flatMap((list) => list.split(","))
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  if (!admins.length) notFound();

  const session = await getNeonAuth()?.getSession();
  const user = session?.data?.user;
  const email = user?.email?.toLowerCase();
  if (session?.error || !user?.emailVerified || !email || !admins.includes(email)) notFound();
  return email;
}

export async function requireLookupFeedbackAdmin() {
  if (!feedbackSecret()) notFound();
  return requireVerifiedAdmin(process.env.ADMIN_EMAILS, process.env.LOOKUP_FEEDBACK_ADMIN_EMAILS);
}
