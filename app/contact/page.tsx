import type { Metadata } from "next";
import { ogImage, site } from "@/lib/site";

const title = "Contact — ScanInsta";
const description = `Contact ${site.name} about feedback, support, or data concerns.`;

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/contact" },
  openGraph: {
    type: "website",
    url: `${site.url}/contact`,
    title,
    description,
    siteName: site.name,
    images: [ogImage],
  },
  twitter: { card: "summary_large_image", title, description, images: [ogImage.url] },
};

export default function ContactPage() {
  return (
    <section className="container-page py-14">
      <div className="mx-auto max-w-2xl">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          Contact
        </h1>
        <div className="mt-6 space-y-5 text-base leading-relaxed text-slate-600">
          <p>
            For support, billing questions, or data concerns, email us at{" "}
            <a
              href={`mailto:${site.email}`}
              className="font-medium text-slate-900 underline underline-offset-2 hover:text-slate-700"
            >
              {site.email}
            </a>
            .
          </p>
          <p>
            You can also use the Feedback Widget — it is available on every
            page of {site.name}.
          </p>
          <p>
            Please do not send Instagram passwords or other sensitive account
            information when contacting {site.name}.
          </p>
        </div>
      </div>
    </section>
  );
}
