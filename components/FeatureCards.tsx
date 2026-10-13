import {
  User,
  BarChart3,
  LayoutGrid,
  ShieldCheck,
} from "lucide-react";

const FEATURES = [
  {
    icon: User,
    title: "Profile Overview",
    text: "Get a clean snapshot of any public Instagram profile with this insta profile viewer — photo, name, bio, and verification status at a glance.",
  },
  {
    icon: BarChart3,
    title: "Follower & Post Counts",
    text: "Quickly check a public account's followers, following, and total posts in one place.",
  },
  {
    icon: LayoutGrid,
    title: "Recent Posts",
    text: "Browse a public account's recent posts as thumbnails without opening an app.",
  },
  {
    icon: ShieldCheck,
    title: "No Login Needed",
    text: "No login, no password, nothing to install. Run every lookup straight from your browser.",
  },
];

export default function FeatureCards({ freeTierEnabled = true }: { freeTierEnabled?: boolean } = {}) {
  return (
    <section id="features" className="container-page py-14">
      <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
        Everything you need from an ig profile viewer
      </h2>
      <p className="mx-auto mt-3 max-w-xl text-center text-slate-600">
        A focused set of tools for viewing public Instagram profiles
        {freeTierEnabled ? " — free to start, right in your browser." : ", right in your browser."}
      </p>

      <div className="mt-10 grid gap-6 sm:grid-cols-2">
        {FEATURES.map((feature) => {
          const Icon = feature.icon;
          return (
            <div
              key={feature.title}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
            >
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="text-base font-semibold text-slate-900">
                {feature.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                {feature.text}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
