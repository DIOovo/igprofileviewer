import { notFound } from "next/navigation";
import { getNeonAuth } from "@/lib/auth/server";
import { createEntitlementStoreFromEnv } from "@/lib/entitlements/store";
import { feedbackSecret } from "@/lib/feedback/config";
import { SURVEY_RATINGS } from "@/lib/feedback/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "ScanInsta 用户问卷", robots: { index: false, follow: false } };

export default async function LookupFeedbackInbox() {
  const admins = [process.env.ADMIN_EMAILS ?? "", process.env.LOOKUP_FEEDBACK_ADMIN_EMAILS ?? ""]
    .flatMap((list) => list.split(","))
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  if (!feedbackSecret() || !admins.length) notFound();
  const session = await getNeonAuth()?.getSession();
  const user = session?.data?.user;
  if (!user?.emailVerified || !admins.includes(user.email?.toLowerCase() ?? "")) notFound();

  const inbox = await createEntitlementStoreFromEnv()?.listLookupFeedback().catch(() => null);
  const total = inbox?.length ?? 0;
  const ratings = SURVEY_RATINGS.map((rating) => ({
    rating, count: inbox?.filter((entry) => entry.rating === rating).length ?? 0,
  }));
  return (
    <main lang="zh-CN" className="mx-auto w-full max-w-3xl px-5 py-12 text-slate-950">
      <h1 className="text-2xl font-bold">ScanInsta 用户问卷</h1>
      <p className="mt-2 text-sm text-slate-600">仅团队可见，显示最近 {total} 份答卷。最多显示 200 份。</p>
      {inbox?.length === 0 && <p className="mt-6">还没有答卷。</p>}
      {!inbox && <p className="mt-6">暂时无法读取答卷。</p>}
      {total > 0 && (
        <section aria-labelledby="survey-ratings" className="mt-6 border-y border-slate-200 py-5">
          <h2 id="survey-ratings" className="font-semibold">使用体验</h2>
          <dl className="mt-3 grid grid-cols-5 gap-2 text-sm">
            {ratings.map(({ rating, count }) => (
              <div key={rating}><dt className="text-slate-600">{rating} 分</dt><dd className="mt-1 font-semibold">{count} 人</dd></div>
            ))}
          </dl>
        </section>
      )}
      <ul className="mt-6 divide-y divide-slate-200">
        {inbox?.map((row, index) => (
          <li key={`${row.submittedAt}-${index}`} className="py-4">
            <p className="font-semibold">{row.rating}/5</p>
            <p className="mt-1 text-sm text-slate-600">{row.operation} · {row.outcome} · <time dateTime={row.submittedAt}>{row.submittedAt.slice(0, 16).replace("T", " ")} UTC</time></p>
            {row.comment && <dl className="mt-2 text-sm">
              <dt className="font-medium">想要的功能</dt>
              <dd className="mt-1 whitespace-pre-wrap break-words">{row.comment}</dd>
            </dl>}
          </li>
        ))}
      </ul>
    </main>
  );
}
