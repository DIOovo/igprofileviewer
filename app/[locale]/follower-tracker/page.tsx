import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { Locale } from "@/i18n/config";
import FollowerTrackerTool from "@/components/FollowerTrackerTool";
import ToolNavigation from "@/components/ToolNavigation";
import JsonLd from "@/components/JsonLd";
import { localizedPath } from "@/lib/auth/paths";
import { buildPageMetadata } from "@/lib/i18n/page-metadata";
import { isNavigationLinkVisible } from "@/lib/i18n/published-pages";
import { site } from "@/lib/site";
type Props={params:Promise<{locale:Locale}>};
export const dynamic="force-dynamic";
export async function generateMetadata({params}:Props):Promise<Metadata>{
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "followerTracker" });
  const title = t("title");
  const metadata = buildPageMetadata({
    locale,
    path: "/follower-tracker",
    title: locale === "en" ? t("socialTitle") : title,
    description: t("description"),
  });
  return { ...metadata, title };
}
export default async function FollowerTrackerPage({params}:Props){
  const {locale}=await params;const t=await getTranslations({locale,namespace:"followerTracker"});
  const sections=t.raw("sections") as [string,string][];
  const faq=t.raw("faq") as [string,string][];
  const steps=t.raw("steps") as string[], links=t.raw("links") as string[], comparison=t.raw("comparison") as string[];
  const url=site.url+localizedPath(locale,"/follower-tracker");
  return <>
    <JsonLd data={{"@context":"https://schema.org","@type":"SoftwareApplication",name:"ScanInsta",url,
      applicationCategory:"BrowserApplication",operatingSystem:"Any",description:t("description")}}/>
    <JsonLd data={{"@context":"https://schema.org","@type":"FAQPage",mainEntity:faq.map(([question,answer])=>({
      "@type":"Question",name:question,acceptedAnswer:{"@type":"Answer",text:answer},
    }))}}/>
    <JsonLd data={{"@context":"https://schema.org","@type":"BreadcrumbList",itemListElement:[
      {"@type":"ListItem",position:1,name:"ScanInsta",item:site.url+localizedPath(locale,"/")},
      {"@type":"ListItem",position:2,name:t("nav"),item:url},
    ]}}/>
    <JsonLd data={{"@context":"https://schema.org","@type":"HowTo",name:sections[1][0],
      step:steps.map((name,i)=>({"@type":"HowToStep",position:i+1,name,text:sections[1][1]}))}}/>
    <section className="container-page py-12 sm:py-20">
      <div className="mx-auto mb-8 max-w-3xl text-center">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">{locale==="en"?"Instagram Follower Viewer":t("nav")}</h1>
        <p className="mt-5 text-lg leading-8 text-slate-600">{t("intro")}</p>
      </div>
      <FollowerTrackerTool/>
      <div className="mt-12"><ToolNavigation active="tracker"/></div>
    </section>
    <div className="container-page max-w-4xl space-y-12 pb-16">
      {sections.map(([heading,body],index)=><section key={heading}>
        <h2 className="text-2xl font-bold">{heading}</h2>
        <p className="mt-4 leading-8 text-slate-600">
          {body}
          {locale === "en" && index === 5 ? (
            <>{" "}To browse saved Stories, use the <Link href="/highlights-viewer" className="text-indigo-700 underline">Instagram highlights viewer</Link>.</>
          ) : null}
        </p>
        {index===1?<ol className="mt-5 grid gap-4 sm:grid-cols-3">{steps.map((step,i)=><li key={step}><h3 className="font-semibold">{i+1}. {step}</h3></li>)}</ol>:null}
        {index===2?<div className="mt-5 grid gap-4 sm:grid-cols-2">{(["followers","following"] as const).map(key=><div key={key} className="rounded-xl border p-5"><h3 className="font-semibold">{t(key)}</h3></div>)}</div>:null}
        {index===5?<div className="mt-5 overflow-x-auto"><table className="w-full text-left text-sm">
          <thead><tr><th className="p-3">{t("nav")}</th><th className="p-3">ScanInsta</th><th className="p-3">{t("manual")}</th></tr></thead>
          <tbody>{comparison.map((label,i)=><tr key={label} className="border-t">
            <th className="p-3 font-normal">{label}</th><td className="p-3">{t([3,4].includes(i)?"no":"yes")}</td>
            <td className="p-3">{i===5?t("yes"):"—"}</td>
          </tr>)}</tbody>
        </table></div>:null}
      </section>)}
      <section><h2 className="text-2xl font-bold">FAQ</h2>
        <div className="mt-6 space-y-3">{faq.map(([q,a])=><details key={q} className="rounded-xl border p-5">
          <summary className="cursor-pointer font-semibold">{q}</summary><p className="mt-3 leading-7 text-slate-600">{a}</p>
        </details>)}</div>
      </section>
      <nav aria-label={t("nav")} className="flex flex-wrap gap-x-6 gap-y-3 text-indigo-700 underline">
        {([["/anonymous-story-viewer","Instagram story viewer"],["/highlights-viewer","view Instagram highlights"],
          ["/post-viewer","Instagram post viewer"],["/comment-viewer","read Instagram comments"],
          ["/instapv-alternative","ScanInsta vs InstaPV"]] as const).map(([path],i)=>
          isNavigationLinkVisible(locale, path)
            ? <Link key={path} href={localizedPath(locale,path)}>{links[i]}</Link>
            : null)}
      </nav>
    </div>
  </>;
}
