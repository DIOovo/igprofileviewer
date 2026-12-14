import "server-only";

import { getNeonAuth } from "@/lib/auth/server";

export async function getMonitorAccount() {
  const session = await getNeonAuth()?.getSession();
  const user = session?.data?.user;
  if (session?.error || !user) return { state: "signedOut" } as const;
  const email = user.email?.trim().toLowerCase();
  if (!user.emailVerified || !email) return { state: "unverified" } as const;
  return { state: "verified", email } as const;
}
