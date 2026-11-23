import { createDatabaseFromEnv } from "@/lib/db";
import { createEntitlementStoreFromEnv } from "@/lib/entitlements/store";
import { requireLookupFeedbackAdmin } from "@/lib/feedback/admin";
import { FEATURE_REWARD_CREDITS, featureProposalsEnabled, listInboxFeatureProposals } from "@/lib/feedback/proposals";
import { FEATURE_REWARD_DAYS, SURVEY_RATINGS } from "@/lib/feedback/types";
import { acceptProposal } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "ScanInsta 用户问卷", robots: { index: false, follow: false } };

const reviewMessages = {
  accepted: "已采纳，会员奖励已发放到用户账户。",
  unavailable: "这条提案已处理或找不到，未重复发放。",
  error: "本次操作未确认。请刷新列表后重试。",
} as const;

export default async function LookupFeedbackInbox({
  searchParams,
}: {
  searchParams?: Promise<{ proposalReview?: string | string[] }>;
}) {
  await requireLookupFeedbackAdmin();
  const proposalsEnabled = featureProposalsEnabled();
  const db = proposalsEnabled ? createDatabaseFromEnv() : null;
  const [inbox, proposals, query] = await Promise.all([
    createEntitlementStoreFromEnv()?.listLookupFeedback().catch(() => null),
    db ? listInboxFeatureProposals(db).catch(() => null) : null,
    searchParams,
  ]);
  const review = query?.proposalReview;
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
      {proposalsEnabled && (
        <section id="feature-proposals" className="mt-8 scroll-mt-24">
          <h2 className="text-lg font-semibold">功能提案</h2>
          {typeof review === "string" && Object.hasOwn(reviewMessages, review) && (
            <p role="status" className="mt-2 text-sm text-indigo-900">{reviewMessages[review as keyof typeof reviewMessages]}</p>
          )}
          {!proposals && <p className="mt-3 text-sm text-slate-600">暂时无法读取功能提案。</p>}
          {proposals?.length === 0 && <p className="mt-3 text-sm text-slate-600">还没有功能提案。</p>}
          <ul className="mt-2 divide-y divide-slate-200">
            {proposals?.map((proposal) => (
              <li key={proposal.id} className="space-y-3 py-4 text-sm">
                <p className="font-medium text-indigo-900">
                  {proposal.accepted_at ? "已采纳" : "待审核"} · <time dateTime={new Date(proposal.created_at).toISOString()}>{new Date(proposal.created_at).toISOString().slice(0, 16).replace("T", " ")} UTC</time>
                </p>
                <dl className="space-y-2">
                  <div>
                    <dt className="font-medium">希望完成什么</dt>
                    <dd className="whitespace-pre-wrap break-words text-slate-700">{proposal.goal}</dd>
                  </div>
                  <div>
                    <dt className="font-medium">目前卡在哪里</dt>
                    <dd className="whitespace-pre-wrap break-words text-slate-700">{proposal.blocker}</dd>
                  </div>
                </dl>
                {proposal.accepted_at ? (
                  <p className="text-slate-600">已发放 {FEATURE_REWARD_DAYS} 天 Plus · {proposal.accepted_by}</p>
                ) : (
                  <form action={acceptProposal}>
                    <input type="hidden" name="id" value={proposal.id} />
                    <button className="min-h-11 rounded-lg bg-indigo-700 px-4 py-2 font-semibold text-white hover:bg-indigo-800" type="submit">
                      采纳并发放 {FEATURE_REWARD_DAYS} 天 Plus（{FEATURE_REWARD_CREDITS} 积分）
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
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
