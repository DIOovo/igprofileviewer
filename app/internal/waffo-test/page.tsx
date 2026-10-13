import { getCurrentUser } from "@/lib/auth/server";
import { isAdmin } from "@/lib/auth/admin";
import { WaffoTestClient } from "./WaffoTestClient";

export default async function WaffoTestPage() {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <main className="mx-auto max-w-lg px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-slate-900">Login required</h1>
        <p className="mt-2 text-slate-600">Please sign in to access this page.</p>
      </main>
    );
  }
  if (!isAdmin(user.email)) {
    return (
      <main className="mx-auto max-w-lg px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-slate-900">403 — Forbidden</h1>
        <p className="mt-2 text-slate-600">You do not have permission to access this page.</p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-bold text-slate-900">Waffo Test — ¥1 Real Payment</h1>
      <p className="mt-1 text-sm text-slate-500">
        Test product: PROD_6PdCbeqMVmtVJZTttNvYzv · CNY ¥1.00 · onetime
      </p>
      <WaffoTestClient />
    </main>
  );
}
