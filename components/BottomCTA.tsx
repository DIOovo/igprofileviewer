"use client";

export default function BottomCTA() {
  function scrollToSearch() {
    document
      .getElementById("search-input")
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
    requestAnimationFrame(() => {
      document.getElementById("search-input")?.focus({ preventScroll: true });
    });
  }

  return (
    <section className="container-page py-14">
      <div className="rounded-3xl bg-gradient-to-br from-indigo-600 to-violet-600 px-6 py-14 text-center">
        <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
          Try it free — no signup
        </h2>
        <p className="mt-3 text-sm text-indigo-100">
          No app · No login · No password
        </p>
        <button
          type="button"
          onClick={scrollToSearch}
          className="mt-7 inline-flex items-center gap-2 rounded-xl bg-white px-7 py-3 text-base font-semibold text-indigo-700 shadow-sm transition-colors hover:bg-indigo-50"
        >
          View a profile
        </button>
      </div>
    </section>
  );
}