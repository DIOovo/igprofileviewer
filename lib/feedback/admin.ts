import "server-only";

import { notFound } from "next/navigation";
import { getNeonAuth } from "@/lib/auth/server";
import { feedbackSecret } from "./config";

export async function requireLookupFeedbackAdmin() {
  const admins = [process.env.ADMIN_EMAILS ?? "", process.env.LOOKUP_FEEDBACK_ADMIN_EMAILS ?? ""]
    .flatMap((list) => list.split(","))
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  if (!feedbackSecret() || !admins.length) notFound();

  const session = await getNeonAuth()?.getSession();
  const user = session?.data?.user;
  const email = user?.email?.toLowerCase();
  if (session?.error || !user?.emailVerified || !email || !admins.includes(email)) notFound();
  return email;
}
