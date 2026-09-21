export default function HowItWorks() {
  const steps = [
    {
      step: "1",
      title: "Enter a username",
      text: "Type an Instagram handle into the search box at the top of the page.",
    },
    {
      step: "2",
      title: "We read the public profile data",
      text: "ScanInsta loads only what is publicly available on that profile.",
    },
    {
      step: "3",
      title: "See bio, follower counts and recent posts",
      text: "Results appear right here on the page — no app, no redirects.",
    },
  ];

  return (
    <section id="how-it-works" className="container-page py-14">
      <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
        How it works
      </h2>
      <p className="mx-auto mt-3 max-w-xl text-center text-slate-600">
        Three steps, done in seconds — right in your browser.
      </p>

      <div className="mt-10 grid gap-6 md:grid-cols-3">
        {steps.map((item) => (
          <div
            key={item.step}
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-full bg-indigo-600 text-sm font-bold text-white">
              {item.step}
            </div>
            <h3 className="text-base font-semibold text-slate-900">
              {item.title}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {item.text}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}