import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Page Not Found | ScanInsta",
  description: "The page you are looking for does not exist or has been moved.",
  // A 404 has no canonical URL; an empty object stops the root layout's
  // homepage canonical from being inherited onto this page.
  alternates: {},
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return (
    <section className="container-page py-20 sm:py-28">
      <div className="mx-auto max-w-xl text-center">
        <p className="text-6xl font-bold tracking-tight text-indigo-600">404</p>
        <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          Page not found
        </h1>
        <p className="mt-4 text-base leading-7 text-slate-600">
          The page you&apos;re looking for doesn&apos;t exist or has been moved.
        </p>
        <Link
          href="/"
          className="mt-8 inline-flex items-center justify-center rounded-xl bg-indigo-600 px-7 py-3 text-base font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700"
        >
          Back to home
        </Link>
      </div>
    </section>
  );
}
