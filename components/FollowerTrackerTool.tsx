"use client";
import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { authClient } from "@/lib/auth/client";
import { localizedPath } from "@/lib/auth/paths";
import { normalizeInstagramUsername } from "@/lib/profile/username";
import type { ListKind, SnapshotState, compareSnapshots } from "@/lib/follower-tracker/model";
import TurnstileWidget from "./TurnstileWidget";
type View = {
 id: string; username: string; kind: ListKind;
 state: Omit<SnapshotState,"cursor"|"cursors">;
 changes: ReturnType<typeof compareSnapshots>; reused: boolean; nextRefreshAt: string | null;
};
export default function FollowerTrackerTool() {
  const t=useTranslations("followerTracker"), locale=useLocale();
  const {data:session,isPending}=authClient.useSession();
  const [username,setUsername]=useState(""),[kind,setKind]=useState<ListKind>(locale==="en"?"followers":"following");
  const [result,setResult]=useState<View|null>(null),[history,setHistory]=useState<View[]>([]);
  const [siteKey,setSiteKey]=useState<string|null>(null),[token,setToken]=useState<string|null>(null);
  const [error,setError]=useState(""),[loading,setLoading]=useState(false),[generation,setGeneration]=useState(0);
  const inFlight=useRef(false), pending=useRef<{id:string;username:string;kind:ListKind;page:number}|null>(null);
  useEffect(()=>{
    if (!session?.user || isPending) return;
    let active=true;
    void fetch("/api/turnstile/config",{cache:"no-store"}).then(r=>r.ok?r.json():Promise.reject())
      .then(d=>{if(active && d.verificationRequired===true)setSiteKey(d.siteKey ?? null);}).catch(()=>{if(active)setError("BOT_VERIFICATION_UNAVAILABLE");});
    void fetch("/api/follower-tracker",{cache:"no-store"}).then(r=>r.ok?r.json():null)
      .then(d=>{if(active && Array.isArray(d?.history))setHistory(d.history);}).catch(()=>{});
    return()=>{active=false;};
  },[session?.user,isPending]);
  async function submit(more=false) {
    if(inFlight.current || !session?.user || !token)return;
    const target=more&&result?result.username:normalizeInstagramUsername(username);
    if(!target){setError("INVALID_USERNAME");return;}
    const direction=more&&result?result.kind:kind;
    const page=more&&result?result.state.pages:0;
    if(!pending.current || pending.current.username!==target || pending.current.kind!==direction || pending.current.page!==page)
      pending.current={id:more&&result?result.id:crypto.randomUUID(),username:target,kind:direction,page};
    const operation=pending.current;
    inFlight.current=true;setLoading(true);setError("");
    const verification=token;setToken(null);
    try{
      const response=await fetch("/api/follower-tracker",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({...operation,turnstileToken:verification}),cache:"no-store"});
      const data=await response.json();
      if(!response.ok || !data.result){setError(data.error ?? "UNAVAILABLE");return;}
      setResult(data.result);
      setHistory(old=>[data.result,...old.filter(row=>row.id!==data.result.id)].slice(0,20));
      pending.current=null;
      window.dispatchEvent(new Event("credits-changed"));
    }catch{setError("NETWORK");}
    finally{inFlight.current=false;setLoading(false);setGeneration(n=>n+1);}
  }
  if(!session?.user)return <div className="mx-auto max-w-xl rounded-2xl border bg-white p-6 text-center">
    <Link className="inline-flex rounded-xl bg-indigo-600 px-6 py-3 font-semibold text-white"
      href={`${localizedPath(locale,"/auth/sign-in")}?returnTo=${encodeURIComponent(localizedPath(locale,"/follower-tracker"))}`}>{t("signIn")}</Link>
    <p className="mt-4 text-sm text-slate-600">{t("cost")}</p>
  </div>;
  const report=result?.state.report;
  const status=result?.state.status;
  return <div className="mx-auto max-w-5xl">
    <form onSubmit={e=>{e.preventDefault();void submit();}} className="mx-auto max-w-xl space-y-4">
      <input aria-label={t("placeholder")} placeholder={t("placeholder")} value={username}
        onChange={e=>{setUsername(e.target.value);pending.current=null;}} maxLength={200}
        className="h-14 w-full rounded-xl border px-4" />
      <select aria-label={t("nav")} value={kind} onChange={e=>{setKind(e.target.value as ListKind);pending.current=null;}}
        className="h-12 w-full rounded-xl border px-4">
        <option value="following">{t("following")}</option><option value="followers">{t("followers")}</option>
      </select>
      <p className="text-sm leading-6 text-slate-600">{t("cost")}</p>
      {siteKey?<TurnstileWidget key={generation} siteKey={siteKey} action="follower_tracker"
        onTokenChange={setToken} onUnavailable={()=>{setToken(null);setError("BOT_VERIFICATION_UNAVAILABLE");}}/>:null}
      <button disabled={loading||!token||isPending} className="w-full rounded-xl bg-indigo-600 px-4 py-3 font-semibold text-white disabled:opacity-50">
        {loading?t("busy"):t("start")}
      </button>
      <Link className="block text-center text-sm text-indigo-700 underline" href={localizedPath(locale,"/pricing")}>{t("pricing")}</Link>
      {error?<p role="alert" className="break-words text-sm text-red-700">{t(
        error==="PROVIDER_BUDGET_REACHED"?"budgetReached":error==="INSUFFICIENT_CREDITS"?"creditsRequired":
        error==="IN_PROGRESS"?"requestBusy":error==="LEASE_EXPIRED"?"expired":error==="PRIVATE_ACCOUNT"?"privateProfile":"failed"
      )}</p>:null}
    </form>
    {result?<section aria-live="polite" className="mt-8 space-y-6 rounded-2xl border bg-white p-5 sm:p-8">
      <h2 className="break-words text-2xl font-bold">@{result.username} · {t(result.kind)}</h2>
      <p>{status==="complete"?t("complete"):status==="incomplete"?t("incomplete"):status==="failed"?t("snapshotFailed"):t("running")}</p>
      <p>{t("loaded")}: {result.state.members.length} / {t("total")}: {result.state.total ?? "—"}</p>
      {result.state.capturedAt?<time dateTime={result.state.capturedAt}>{new Date(result.state.capturedAt).toLocaleString(locale)}</time>:null}
      {report?<div>
        <h3 className="text-xl font-semibold">{t("report")}</h3>
        <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
          {([
            ["followers",report.followers],["following",report.following],["posts",report.sampledPosts],
            ["engagement",report.engagementRate===null?null:`${(report.engagementRate*100).toFixed(2)}%`],
            ["frequency",report.postsPerWeek?.toFixed(2) ?? null],["window",report.windowDays?.toFixed(1) ?? null],
          ] as const).map(([label,value])=><div key={label}><dt className="text-sm text-slate-500">{t(label)}</dt><dd className="font-semibold">{value ?? "—"}</dd></div>)}
        </dl>
        {report.topPost?<a className="mt-4 inline-block text-indigo-700 underline" href={report.topPost} target="_blank" rel="noopener noreferrer">{t("top")}</a>:null}
        <ul className="mt-3 space-y-2 text-sm">{report.recentPosts.map((post,i)=><li key={i}>
          {post.url?<a className="text-indigo-700 underline" href={post.url} target="_blank" rel="noopener noreferrer">Instagram · {i+1}</a>:null}
          {" · "}{t("likes")}: {post.likes??"—"} · {t("comments")}: {post.comments??"—"}
        </li>)}</ul>
      </div>:null}
      {status==="running"?<button type="button" onClick={()=>void submit(true)} disabled={loading||!token}
        className="rounded-xl bg-indigo-600 px-5 py-3 font-semibold text-white disabled:opacity-50">{t("more")}</button>:null}
      {result.nextRefreshAt?<p className="text-sm text-slate-600">{t("refresh",{date:new Date(result.nextRefreshAt).toLocaleString(locale)})}</p>:null}
      {result.changes?<div className="grid gap-5 sm:grid-cols-2">
        {(["added","missing"] as const).map(key=><div key={key}><h3 className="font-semibold">{t(key)}</h3>
          <ul>{result.changes![key].map(m=><li key={m.id}>@{m.username}</li>)}</ul></div>)}
        <p className="text-sm text-slate-500">{t("observed")}</p>
      </div>:<p className="text-sm text-slate-600">{t(status==="incomplete"?"incomplete":"baseline")}</p>}
      <ul className="grid max-h-80 grid-cols-1 gap-2 overflow-auto text-sm sm:grid-cols-2">
        {result.state.members.map(m=><li key={m.id} className="min-w-0 truncate">
          <a className="text-indigo-700" href={`https://www.instagram.com/${encodeURIComponent(m.username)}/`} target="_blank" rel="noopener noreferrer">@{m.username}</a>{m.name?` · ${m.name}`:""}
        </li>)}
      </ul>
    </section>:null}
    {history.length?<section className="mt-8"><h2 className="text-xl font-semibold">{t("history")}</h2>
      <ul className="mt-4 space-y-3">{history.map(row=><li key={row.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4">
        <span className="break-all">@{row.username} · {t(row.kind)} · {row.state.pages}/10</span>
        <button className="text-indigo-700 underline" type="button" disabled={loading} onClick={()=>{setResult(row);pending.current=null;}}>{t("reopen")}</button>
      </li>)}</ul>
    </section>:null}
  </div>;
}
