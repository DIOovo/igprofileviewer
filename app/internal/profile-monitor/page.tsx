import { createDatabaseFromEnv } from "@/lib/db";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PROFILE_MONITOR_ADMIN_PATH } from "@/lib/auth/paths";
import { getVerifiedAdminAccess } from "@/lib/feedback/admin";
import { monitorEnabled, monitorSender } from "@/lib/profile/monitor-access";
import { approveMonitor } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "ScanInsta 监控内测", robots: { index: false, follow: false } };

const outcomes: Record<string, string> = {
  sent: "已通过审核，邀请邮件已发送。",
  queued: "已通过审核，邮件发送待确认。",
  unavailable: "没有空余名额、申请已处理，或监控尚未启用。",
  error: "操作结果待确认。请查看下方申请状态，必要时刷新后重试。",
};

export default async function MonitorAdmin({ searchParams }: { searchParams: Promise<{ outcome?: string }> }) {
  const access = await getVerifiedAdminAccess(process.env.ADMIN_EMAILS, process.env.PROFILE_MONITOR_ADMIN_EMAILS);
  if (access.status === "signed_out") {
    redirect(`/auth/sign-in?returnTo=${encodeURIComponent(PROFILE_MONITOR_ADMIN_PATH)}`);
  }
  if (access.status === "denied") {
    return (
      <main lang="zh-CN" className="mx-auto w-full max-w-lg px-5 py-12">
        <h1 className="text-2xl font-bold">需要管理员权限</h1>
        <p className="mt-3 text-sm text-slate-700">请使用已验证邮箱的 ScanInsta 管理员账号登录，然后重新打开此页面。</p>
        <Link href="/account" className="mt-5 inline-block text-sm font-semibold text-indigo-700 underline">查看当前账号</Link>
      </main>
    );
  }

  const [{ outcome }, applicants] = await Promise.all([
    searchParams,
    createDatabaseFromEnv()?.query<{
      confirmation_id: string; email: string; monitor_slot: number | null;
      trial_requested: boolean; trial_started: boolean; trial_expired: boolean;
      monitor_stopped_at: string | null; monitor_username: string | null; monitor_watermark: string | null; sent_at: string | null;
    }>(
      `select w.confirmation_id, w.email, w.monitor_slot, w.monitor_stopped_at, w.monitor_username, w.monitor_watermark, m.sent_at,
         w.monitor_trial_requested_at is not null as trial_requested,
         w.monitor_trial_ends_at is not null as trial_started,
         coalesce(w.monitor_trial_ends_at <= statement_timestamp(), false) as trial_expired
       from public.profile_monitor_waitlist w left join public.profile_monitor_mail m
         on m.application_id = w.confirmation_id and m.kind = 'invite'
       order by (w.monitor_slot is null), w.created_at desc limit 200`,
    ).catch(() => null),
  ]);
  const configured = Boolean(monitorEnabled() && monitorSender());
  const slots = applicants?.filter((applicant) => applicant.monitor_slot !== null && !applicant.trial_expired).length ?? 0;
  return (
    <main lang="zh-CN" className="mx-auto w-full max-w-3xl px-5 py-12">
      <h1 className="text-2xl font-bold">监控内测申请</h1>
      <p className="mt-2 text-sm text-slate-600">旧内测占用 {slots} / 20 个名额。新申请提交公开账号后自动开始 7 天试用。</p>
      {outcome && Object.hasOwn(outcomes, outcome) && <p role="status" className="mt-4">{outcomes[outcome]}</p>}
      {!configured && <p className="mt-4">监控尚未启用或邮件配置缺失。</p>}
      {!applicants && <p className="mt-4">暂时无法读取申请。</p>}
      {applicants?.length === 0 && <p className="mt-4">暂无申请。</p>}
      <ul className="mt-5 divide-y divide-slate-200">
        {applicants?.map((applicant) => (
          <li key={applicant.confirmation_id} className="flex flex-wrap items-center justify-between gap-4 py-4">
            <div>
              <p className="break-all font-medium">{applicant.email}</p>
              {applicant.monitor_username && <p className="text-sm text-slate-700">@{applicant.monitor_username}</p>}
              <p className="text-sm text-slate-600">{applicant.monitor_stopped_at ? "已停止"
                : applicant.trial_expired ? "试用已到期"
                : applicant.trial_started ? (applicant.monitor_watermark ? "试用监控中" : "试用已开始，等待首次检查")
                : !applicant.monitor_slot && applicant.trial_requested ? "已通过，待填写监控账号"
                : !applicant.monitor_slot ? "待审核"
                : applicant.monitor_watermark ? "已开始检查"
                : applicant.monitor_username ? "已审核，等待首次检查"
                : applicant.sent_at ? "已邀请，待绑定" : "已审核，邀请发送待确认"}</p>
            </div>
            {configured && !applicant.monitor_slot && !applicant.monitor_stopped_at && !applicant.trial_requested && (
              <form action={approveMonitor}>
                <input type="hidden" name="id" value={applicant.confirmation_id} />
                <button disabled={slots >= 20} className="min-h-11 rounded-lg bg-indigo-700 px-4 text-sm font-semibold text-white disabled:opacity-50">通过并发送邀请</button>
              </form>
            )}
          </li>
        ))}
      </ul>
    </main>
  );
}
