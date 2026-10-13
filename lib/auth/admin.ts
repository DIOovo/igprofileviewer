import "server-only";

export function isAdmin(email: string | null): boolean {
  if (!email) return false;
  const allowed = process.env.ADMIN_EMAILS?.split(",").map((e) => e.trim().toLowerCase()) ?? [];
  return allowed.includes(email.toLowerCase());
}
