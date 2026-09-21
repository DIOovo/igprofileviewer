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
import FAQ from "@/components/FAQ";
import BottomCTA from "@/components/BottomCTA";
import { site } from "@/lib/site";
import { FAQ_ITEMS } from "@/lib/faq";

export const metadata: Metadata = {
  title: site.title,
  description: site.description,
};

const organizationSchema = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: site.name,
  url: site.url,
  description: site.description,
};

const websiteSchema = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: site.name,
  url: site.url,
  description: site.description,
};

const webApplicationSchema = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: site.name,
  url: site.url,
  applicationCategory: "UtilitiesApplication",
  operatingSystem: "Any",
  browserRequirements: "Requires a modern web browser",
  description: site.description,
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD",
  },
  featureList: [
    "View public Instagram profile photo and bio",
    "View public follower, following, and post counts",
    "View recent public posts",
    "No login or password required",
  ],
};

const faqSchema = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQ_ITEMS.map((item) => ({
    "@type": "Question",
    name: item.question,
    acceptedAnswer: {
      "@type": "Answer",
      text: item.answer,
    },
  })),
};

export default function HomePage() {
  return (
    <>
      <JsonLd
        data={[
          organizationSchema,
          websiteSchema,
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
            <HeroSearch />
          </div>

          <div className="mt-5">
            <TrustBar />
          </div>

          <div className="mt-10">
            <AdSlot variant="leaderboard" />
          </div>
        </div>
      </section>

      <HowItWorks />
      <FeatureCards />
      <UseCases />
      <ComparisonTable />

      <section className="container-page py-14">
        <AdSlot variant="rectangle" />
      </section>

      <WhyChooseUs />
      <FAQ />
      <BottomCTA />
    </>
  );
}
