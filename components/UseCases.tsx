import {
  Target,
  LineChart,
  Handshake,
  Newspaper,
} from "lucide-react";

const USE_CASES = [
  {
    icon: Target,
    title: "Influencer vetting",
    text: "Brands quickly review a public influencer profile before reaching out — bio, follower counts, and recent content in one screen.",
  },
  {
    icon: LineChart,
    title: "Competitor research",
    text: "Track what a competitor shares publicly, from post volume to follower growth signals.",
  },
  {
    icon: Handshake,
    title: "Brand partnership screening",
    text: "Browse a public account's recent posts before committing to a collaboration.",
  },
  {
    icon: Newspaper,
    title: "Media & PR research",
    text: "Journalists and PR teams gather publicly available profile context for stories and outreach.",
  },
];

export default function UseCases() {
  return (
    <section className="container-page py-14">
      <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
        Built for research — an instagram account viewer you can trust
      </h2>
      <p className="mx-auto mt-3 max-w-xl text-center text-slate-600">
        ScanInsta is designed for vetting, screening, and competitor research —
        public data only.
      </p>

      <div className="mt-10 grid gap-6 sm:grid-cols-2">
        {USE_CASES.map((useCase) => {
          const Icon = useCase.icon;
          return (
            <div
              key={useCase.title}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
            >
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg bg-violet-50 text-violet-600">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="text-base font-semibold text-slate-900">
                {useCase.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                {useCase.text}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}