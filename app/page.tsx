import type { Metadata } from "next";
import JsonLd from "@/components/JsonLd";
import HeroSearch from "@/components/HeroSearch";
import TrustBar from "@/components/TrustBar";
import AdSlot from "@/components/AdSlot";
import HowItWorks from "@/components/HowItWorks";
import FeatureCards from "@/components/FeatureCards";
import UseCases from "@/components/UseCases";
import ComparisonTable from "@/components/ComparisonTable";
import WhyChooseUs from "@/components/WhyChooseUs";
import ContentSections from "@/components/ContentSections";
import FAQ from "@/components/FAQ";
import BottomCTA from "@/components/BottomCTA";
import ProfileExample from "@/components/ProfileExample";
import { site } from "@/lib/site";
import { buildFaqPageSchema } from "@/lib/faq";
import { isAdEnabled } from "@/lib/ads";
import { isFreeTierEnabled } from "@/lib/feature-flags";

export async function generateMetadata(): Promise<Metadata> {
  const freeTierEnabled = await isFreeTierEnabled();
  return {
    title: site.title,
    description: freeTierEnabled ? site.description : site.descriptionPaid,
  };
}

export const dynamic = "force-dynamic";
export const revalidate = 86_400;

function buildOrganizationSchema(freeTierEnabled: boolean) {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: site.name,
    url: site.url,
    description: freeTierEnabled ? site.description : site.descriptionPaid,
  };
}

function buildWebsiteSchema(freeTierEnabled: boolean) {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: site.name,
    url: site.url,
    description: freeTierEnabled ? site.description : site.descriptionPaid,
  };
}

function buildWebApplicationSchema(freeTierEnabled: boolean) {
  return {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: site.name,
    url: site.url,
    applicationCategory: "UtilitiesApplication",
    operatingSystem: "Any",
    browserRequirements: "Requires a modern web browser",
    description: freeTierEnabled ? site.description : site.descriptionPaid,
    offers: freeTierEnabled
      ? {
          "@type": "AggregateOffer",
          lowPrice: "0",
          highPrice: "79",
          priceCurrency: "USD",
          offerCount: "4",
        }
      : {
          "@type": "AggregateOffer",
          lowPrice: "9",
          highPrice: "79",
          priceCurrency: "USD",
          offerCount: "3",
        },
    featureList: [
      "View public Instagram profile photo and bio",
      "View public follower, following, and post counts",
      "View recent public posts",
      "View public Instagram posts",
      "View public Instagram story highlights",
      "No login or password required",
    ],
  };
}

export default async function HomePage() {
  const [example, adsEnabled, freeTierEnabled] = await Promise.all([
    ProfileExample(),
    Promise.resolve(isAdEnabled()),
    isFreeTierEnabled(),
  ]);

  const webApplicationSchema = buildWebApplicationSchema(freeTierEnabled);
  const faqSchema = buildFaqPageSchema(freeTierEnabled);

  return (
    <>
      <JsonLd
        data={[
          buildOrganizationSchema(freeTierEnabled),
          buildWebsiteSchema(freeTierEnabled),
          webApplicationSchema,
          faqSchema,
        ]}
      />

      {/* Hero */}
      <section className="relative overflow-hidden border-b border-slate-200 bg-white">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-gradient-to-b from-indigo-50/70 to-transparent" />
        <div className="container-page relative py-14 sm:py-20">
          <div className="mx-auto max-w-3xl text-center">
            <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl">
              Instagram Profile Viewer
            </h1>
            <p className="mx-auto mt-4 max-w-2xl text-base text-slate-600 sm:text-lg">
              {site.tagline}
            </p>
          </div>

          <div className="mt-8">
            <HeroSearch profileLookupEnabled={process.env.PROFILE_LOOKUP_ENABLED === "true"} />
          </div>

          <div className="mt-5">
            <TrustBar />
          </div>

          <p className="mt-5 flex flex-wrap items-center justify-center gap-x-2 text-sm text-slate-600">
            <span className="inline-flex items-center gap-2">
              Looking up one post?
              <a href="/post-viewer" className="font-semibold text-indigo-600 hover:text-indigo-700">
                Instagram Post Viewer →
              </a>
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="text-slate-300">·</span>
              Exploring saved Stories?
              <a href="/highlights-viewer" className="font-semibold text-indigo-600 hover:text-indigo-700">
                Instagram Highlights Viewer →
              </a>
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="text-slate-300">·</span>
              Looking for Stories that are still live?
              <a href="/anonymous-story-viewer" className="font-semibold text-indigo-600 hover:text-indigo-700">
                Anonymous Instagram Story Viewer →
              </a>
            </span>
          </p>

          {adsEnabled ? (
            <div className="mt-10">
              <AdSlot variant="leaderboard" />
            </div>
          ) : null}
        </div>
      </section>

      <section className="container-page py-14" aria-labelledby="profile-example-heading">
        <div className="mx-auto max-w-3xl">
          <h2 id="profile-example-heading" className="mb-8 text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            See what you get
          </h2>
          {example}
        </div>
      </section>

      <HowItWorks />
      <FeatureCards freeTierEnabled={freeTierEnabled} />
      <UseCases />
      <ComparisonTable freeTierEnabled={freeTierEnabled} />

      {adsEnabled ? (
        <section className="container-page py-14">
          <AdSlot variant="rectangle" />
        </section>
      ) : null}

      <WhyChooseUs freeTierEnabled={freeTierEnabled} />
      <ContentSections />
      <FAQ freeTierEnabled={freeTierEnabled} />
      <BottomCTA freeTierEnabled={freeTierEnabled} />
    </>
  );
}
