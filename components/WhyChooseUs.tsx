import { Globe, ShieldCheck, Zap, Briefcase } from "lucide-react";

const POINTS = [
  {
    icon: Globe,
    title: "No App, Ever",
    text: "Run every lookup directly in your browser. Nothing to download and nothing to keep updated.",
  },
  {
    icon: ShieldCheck,
    title: "Public Data Only",
    text: "ScanInsta reads publicly available profile information — nothing more.",
  },
  {
    icon: Zap,
    title: "Free to Start",
    text: "Run up to 3 lookups a day at no cost — no signup, no card.",
  },
  {
    icon: Briefcase,
    title: "Built for Research",
    text: "Made for brand research, vetting, and competitor screening.",
  },
];

export default function WhyChooseUs({ freeTierEnabled = true }: { freeTierEnabled?: boolean } = {}) {
  const points = freeTierEnabled ? POINTS : POINTS.filter((p) => p.title !== "Free to Start");
  return (
    <section className="container-page py-14">
      <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
        Why choose ScanInsta
      </h2>
      <p className="mx-auto mt-3 max-w-xl text-center text-slate-600">
        A lightweight, honest tool for viewing public Instagram profiles.
      </p>

      <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {points.map((point) => {
          const Icon = point.icon;
          return (
            <div
              key={point.title}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
            >
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="text-base font-semibold text-slate-900">
                {point.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                {point.text}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
