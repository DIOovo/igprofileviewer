import type { Metadata } from "next";
import { ogImage, site } from "@/lib/site";
import { isFreeTierEnabled } from "@/lib/feature-flags";
import { buildPageMetadata } from "@/lib/i18n/page-metadata";

const title = "Terms of Service — ScanInsta";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const freeTierEnabled = await isFreeTierEnabled();
  const description = freeTierEnabled
    ? "The terms for using ScanInsta, a free-to-start tool for viewing public Instagram profiles."
    : "The terms for using ScanInsta, a tool for viewing public Instagram profiles.";

  return buildPageMetadata({
    locale: locale as any,
    path: "/terms",
    title,
    description,
    openGraph: {
      type: "website",
      images: [ogImage],
    },
    twitter: {
      images: [ogImage.url],
    },
  });
}

export default function TermsPage() {
  return (
    <section className="container-page py-14">
      <div className="mx-auto max-w-2xl">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          Terms of Service
        </h1>
        <p className="mt-3 text-sm text-slate-500">
          Last updated: October 10, 2026
        </p>

        <div className="mt-6 space-y-5 text-base leading-relaxed text-slate-600">
          <p>
            These Terms of Service (&quot;Terms&quot;) govern your use of{" "}
            {site.name} (&quot;the Service&quot;). By using the Service, you
            agree to these Terms.
          </p>

          <h2 className="text-xl font-semibold text-slate-900">
            1. What the Service does
          </h2>
          <p>
            {site.name} is a tool for viewing publicly available Instagram
            profile information. It provides access to public profile data only
            — including profile photos, bios, follower and post counts, and
            recent public posts.
          </p>

          <h2 className="text-xl font-semibold text-slate-900">
            2. Public data only
          </h2>
          <p>
            {site.name} does not provide access to private Instagram accounts.
            We do not offer, claim, or attempt any means of viewing private
            profiles. You agree not to use the Service to attempt to access
            private or non-public information.
          </p>

          <h2 className="text-xl font-semibold text-slate-900">
            3. Acceptable use
          </h2>
          <p>
            You agree to use the Service lawfully and for legitimate research
            or informational purposes. You may not use the Service to harass,
            defraud, or violate the rights of others, or in any way that
            violates Instagram&apos;s terms of service.
          </p>

          <h2 className="text-xl font-semibold text-slate-900">
            4. No affiliation
          </h2>
          <p>
            {site.name} is an independent tool and is not affiliated with,
            endorsed by, or sponsored by Instagram or Meta. All Instagram
            trademarks and logos are the property of their respective owners.
          </p>

          <h2 className="text-xl font-semibold text-slate-900">
            5. Availability
          </h2>
          <p>
            The Service is provided on an &quot;as is&quot; and &quot;as
            available&quot; basis. We do not guarantee uninterrupted access or
            that public profile data will always be available.
          </p>

          <h2 className="text-xl font-semibold text-slate-900">
            6. Billing &amp; Refunds
          </h2>
          <p>
            {site.name} offers recurring paid subscriptions and one-time credit
            packages. Subscription charges recur according to the selected
            billing cycle until canceled. Credit packages are charged once at
            purchase.
          </p>
          <p>
            <strong className="font-semibold text-slate-900">
              Subscription Cancellation:
            </strong>{" "}
            You can manage and cancel your subscription through Waffo&apos;s
            Buyer Portal using the link in your payment confirmation email.
            Cancellation stops future renewals, and your paid access continues
            until the end of the current billing period. Waffo asks you to
            cancel at least 48 hours before your next renewal. For assistance,
            contact {site.email}.
          </p>
          <p>
            <strong className="font-semibold text-slate-900">
              Subscription Refunds:
            </strong>{" "}
            Refund requests should normally be submitted within 7 days of the
            relevant charge. Refunds may be approved for duplicate charges, paid
            benefits that were not delivered, or verified significant service
            failures. Other subscription charges are generally non-refundable,
            except where required by law.
          </p>
          <p>
            <strong className="font-semibold text-slate-900">
              Credit Package Refunds:
            </strong>{" "}
            Refunds may be requested within 7 days of purchase if the purchased
            credits remain unused. Used credits are generally non-refundable.
            Verified duplicate charges or undelivered credits may qualify for a
            refund regardless of ordinary eligibility limits, subject to
            applicable law.
          </p>
          <p>
            <strong className="font-semibold text-slate-900">
              Free Usage:
            </strong>{" "}
            Free daily allowances are provided at no charge and are not eligible
            for monetary refunds because no payment was collected.
          </p>
          <p>
            <strong className="font-semibold text-slate-900">
              Refund Requests:
            </strong>{" "}
            You can submit a refund request directly through Waffo&apos;s
            Buyer Portal using the link in your payment confirmation email.
            For assistance, email{" "}
            <a
              href={`mailto:${site.email}`}
              className="font-medium text-slate-900 underline underline-offset-2 hover:text-slate-700"
            >
              {site.email}
            </a>{" "}
            with your account email, transaction reference, purchase date, and
            reason for the request. We aim to review requests within 7 business
            days. Approved refunds are processed through the original payment
            method where supported. Bank or payment-provider processing times
            may vary.
          </p>
          <p>
            Nothing in this policy limits non-waivable consumer rights under
            applicable law.
          </p>

          <h2 className="text-xl font-semibold text-slate-900">
            7. Violations &amp; Termination
          </h2>
          <p>
            Users must comply with these Terms and applicable laws. Prohibited
            conduct includes fraudulent activity, unauthorized access, abuse of
            the Service, attempts to bypass usage limits, and violations of
            third-party rights.
          </p>
          <p>
            If a user violates these Terms, {site.name} may issue a warning,
            restrict access, suspend an account, or terminate the Service,
            depending on the severity of the violation. We may remove related
            content or data where necessary and legally permitted.
          </p>
          <p>
            Users may request a review or restoration of access by contacting{" "}
            <a
              href={`mailto:${site.email}`}
              className="font-medium text-slate-900 underline underline-offset-2 hover:text-slate-700"
            >
              {site.email}
            </a>
            . We will assess the circumstances and may restore access after the
            issue has been resolved.
          </p>
          <p>
            Termination does not remove any refund, data protection, or other
            rights that cannot lawfully be waived.
          </p>

          <h2 className="text-xl font-semibold text-slate-900">
            8. Changes
          </h2>
          <p>
            We may update these Terms from time to time. Continued use of the
            Service after changes constitutes acceptance of the updated Terms.
          </p>

          <h2 className="text-xl font-semibold text-slate-900">
            9. Contact
          </h2>
          <p>
            Questions about these Terms? Email us at{" "}
            <a
              href={`mailto:${site.email}`}
              className="font-medium text-slate-900 underline underline-offset-2 hover:text-slate-700"
            >
              {site.email}
            </a>
            .
          </p>
        </div>
      </div>
    </section>
  );
}
