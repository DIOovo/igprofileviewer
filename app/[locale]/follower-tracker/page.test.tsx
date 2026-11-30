// @vitest-environment jsdom
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import messages from "@/messages/en.json";
vi.mock("@/components/FollowerTrackerTool",()=>({default:()=>createElement("div",{"data-tool":"tracker"})}));
vi.mock("@/components/ToolNavigation",()=>({default:()=>null}));
vi.mock("next-intl/server",async()=>{
 const all={en:messages,de:(await import("@/messages/de.json")).default,fr:(await import("@/messages/fr.json")).default,
  "pt-br":(await import("@/messages/pt-br.json")).default,es:(await import("@/messages/es.json")).default};
 return {getTranslations:async({locale}:{locale:keyof typeof all})=>{
  const data=all[locale].followerTracker;
  const t=(key:keyof typeof data)=>data[key];
  t.raw=(key:keyof typeof data)=>data[key];return t;
 }};
});
import Page,{generateMetadata} from "./page";
import type { Locale } from "@/i18n/config";
describe("localized tracker SEO and truthful capability boundaries",()=>{
 it.each(["en","de","fr","pt-br","es"] as Locale[])("publishes the localized canonical, matching FAQ schema and ten visible FAQs: %s",async(locale)=>{
  const params=Promise.resolve({locale});
  const metadata=await generateMetadata({params});
  const expected="https://scaninsta.com"+(locale==="en"?"":"/"+locale)+"/follower-tracker";
  expect(metadata.alternates?.canonical).toBe(expected);
  expect(metadata.alternates?.languages?.["x-default"]).toBe("https://scaninsta.com/follower-tracker");
  expect(Object.keys(metadata.alternates?.languages??{})).toHaveLength(6);
  const html=renderToStaticMarkup(await Page({params}));
  expect((html.match(/<details/g)??[])).toHaveLength(10);
  const scripts=[...html.matchAll(/<script[^>]*>(.*?)<\/script>/g)].map(m=>JSON.parse(m[1]));
  const faq=scripts.find(s=>s["@type"]==="FAQPage");
  expect(faq.mainEntity).toHaveLength(10);
  for(const question of faq.mainEntity){
   // Compare decoded visible text, without confusing HTML entity escaping.
   const document=new DOMParser().parseFromString(html,"text/html");
   expect(document.body.textContent).toContain(question.name);
   expect(document.body.textContent).toContain(question.acceptedAnswer.text);
  }
  const app=scripts.find(s=>s["@type"]==="SoftwareApplication");
  expect(app.url).toBe(expected);expect(app).not.toHaveProperty("offers");
  if (locale === "es") {
    const document = new DOMParser().parseFromString(html, "text/html");
    expect([...document.querySelectorAll("nav a")].map(link => link.getAttribute("href")))
      .toEqual(["/es/anonymous-story-viewer"]);
  } else {
    expect(html).toContain((locale==="en"?"":"/"+locale)+"/comment-viewer");
  }
 });
 it("prioritizes viewing followers in English and preserves the existing page structure",async()=>{
  const params=Promise.resolve({locale:"en" as const});
  const metadata=await generateMetadata({params});
  const html=renderToStaticMarkup(await Page({params}));
  const document=new DOMParser().parseFromString(html,"text/html");
  expect(document.querySelector("h1")?.textContent).toBe("Instagram Follower Viewer");
  expect(metadata.title).toBe("Instagram Follower Viewer & Tracker — View Public Followers");
  expect(metadata.openGraph?.title).toBe("Instagram Follower Viewer — View Public Followers");
  expect(metadata.twitter?.title).toBe("Instagram Follower Viewer — View Public Followers");
  expect(document.querySelector('section p a[href="/highlights-viewer"]')?.textContent).toBe("Instagram highlights viewer");
  expect(metadata.description).toContain("ScanInsta sign-in and Credits required");
  expect(document.body.textContent).toContain("View the Accounts a Public Instagram Profile Follows");
  expect(document.body.textContent).toContain("two complete snapshots");
  expect(messages.followerTracker.sections).toHaveLength(6);
  expect(messages.followerTracker.steps).toHaveLength(3);
  expect(messages.followerTracker.intro.split(/\s+/).length).toBeLessThanOrEqual(40);
  for(const [,answer]of messages.followerTracker.faq)expect(answer.split(/\s+/).length).toBeGreaterThanOrEqual(40);
 });
});
