import type { Metadata } from "next";
import { ogImage, site } from "@/lib/site";
import { buildPageMetadata } from "@/lib/i18n/page-metadata";

const title = "Privacy Policy — ScanInsta";
const description =
  "How ScanInsta handles data when you use the tool to view public Instagram profiles.";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return buildPageMetadata({
    locale: locale as any,
    path: "/privacy",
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

export default function PrivacyPage() {
  return (
    <section className="container-page py-14">
      <div className="mx-auto max-w-2xl">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          Privacy Policy
        </h1>
        <p className="mt-3 text-sm text-slate-500">
          Last updated December 8, 2026
        </p>

        <div className="mt-6 space-y-5 text-base leading-relaxed text-slate-600">
          <p>
            This Privacy Policy explains what information {site.name}{" "}
            (&quot;we&quot;, &quot;us&quot;, &quot;our&quot;) processes when you
            use our website.
          </p>

          <h2 className="text-xl font-semibold text-slate-900">
            Information We Process
          </h2>
          <p>
            The information we process through {site.name} is limited. We do not
            require an Instagram login, and we never ask for any user&apos;s
            password. For Instagram lookups, we handle the publicly available
            data for the username you look up. Our hosting
            infrastructure may also log standard technical information such as
            browser type, device type, and approximate request data to keep the
            service running and secure. This does not include Instagram
            passwords or private account content.
          </p>

          <h2 className="text-xl font-semibold text-slate-900">
            Sign-In and Account Information
          </h2>
          <p>
            If you sign in by email, we use your address to send a verification
            code. If you choose Google sign-in, Google shares your account
            identifier, email address, and basic profile information such as
            your name and profile image with Neon Auth, our authentication
            provider. We use this information to authenticate you, maintain
            your account, and keep your credits and subscriptions available
            when you sign in.
          </p>

          <h2 className="text-xl font-semibold text-slate-900">
            Public Instagram Profile Data
          </h2>
          <p>
            {site.name} only reads publicly available Instagram profile
            information. When you enter a username, we fetch the public data for
            that profile — such as profile photo, bio, follower, following, and
            post counts, and recent public posts. We do not collect private
            account data, and we do not attempt to access private Instagram
            profiles. The username you enter may be sent to a data provider and
            cached for up to 24 hours to reduce repeated requests.
          </p>

          <h2 className="text-xl font-semibold text-slate-900">
            Cookies and Similar Technologies
          </h2>
          <p>
            {site.name} and its service providers may use cookies, browser
            storage, and similar technologies to operate, secure, measure, and
            improve the website. These technologies can help remember technical
            preferences, understand how pages are used, detect abuse, and
            measure site performance. A cookie is a small text file stored by
            your browser, and similar identifiers can also be kept in browser
            storage.
          </p>

          <h2 className="text-xl font-semibold text-slate-900">
            Analytics
          </h2>
          <p>
            {site.name} uses Google Analytics to understand how the site is used
            and to measure performance. Google Analytics may use cookies or
            similar identifiers to process information such as page views,
            browser or device information, approximate geographic information
            derived from network data, and general interaction data. We do not
            intentionally send Instagram usernames entered into the profile
            lookup tool to Google Analytics.
          </p>
          <p>
            When enabled, Microsoft Clarity helps us understand clicks and
            scrolling. It masks page content in recordings and runs with
            Clarity cookies disabled.
          </p>

          <h2 className="text-xl font-semibold text-slate-900">
            Advertising
          </h2>
          <p>
            If Google AdSense is enabled, Google and its advertising partners may
            use cookies or similar technologies to serve, measure, and, where
            permitted, personalize advertising. Where applicable law requires
            consent for advertising technologies, those technologies will be
            subject to the appropriate consent choices.
          </p>

          <h2 className="text-xl font-semibold text-slate-900">
            Third-Party Services
          </h2>
          <p>
            We may use third-party analytics or advertising services to
            understand usage and support the service. Where such services
            are used, they process data under their own privacy policies.
          </p>

          <h2 className="text-xl font-semibold text-slate-900">
            Data Retention
          </h2>
          <p>
            Public profile data is used to show requested profiles and the
            homepage example. A username and its public profile data may be
            cached for up to 24 hours after a successful lookup to reduce
            repeated requests.
          </p>

          <h2 className="text-xl font-semibold text-slate-900">
            Your Data Rights
          </h2>
          <p>
            Depending on applicable law, you may have the right to access,
            correct, delete, or obtain a copy of your personal information;
            request restrictions on certain processing; object to certain uses;
            and withdraw consent where processing relies on consent.
          </p>
          <p>
            To exercise these rights or request deletion of your {site.name}{" "}
            account, email{" "}
            <a
              href={`mailto:${site.email}`}
              className="font-medium text-slate-900 underline underline-offset-2 hover:text-slate-700"
            >
              {site.email}
            </a>{" "}
            from your registered email address and describe your request.
          </p>
          <p>
            We may verify your identity before processing a request. We aim to
            respond within 30 calendar days, or within any shorter period
            required by applicable law. If additional time is legally permitted
            and necessary, we will inform you.
          </p>
          <p>
            Some information, including transaction records, may need to be
            retained to meet legal, accounting, security, or dispute-resolution
            obligations. Account deletion does not necessarily erase records
            that we are legally required to keep.
          </p>
          <p>
            Where applicable, you may also contact your local data protection
            authority.
          </p>

          <h2 className="text-xl font-semibold text-slate-900">
            Your Choices
          </h2>
          <p>
            You can control or delete cookies and similar technologies through
            your browser settings, including blocking them. Disabling some
            technologies may affect certain site features. We do not currently
            offer a separate on-site cookie consent control.
          </p>

          <h2 className="text-xl font-semibold text-slate-900">
            Children&apos;s Privacy
          </h2>
          <p>
            {site.name} is a general-audience service and is not directed to
            children. We do not knowingly collect personal information from
            children. If you believe a child has provided personal information
            through the site, contact us so we can address it.
          </p>

          <h2 className="text-xl font-semibold text-slate-900">
            Changes to This Policy
          </h2>
          <p>
            We may update this Privacy Policy from time to time. When we make
            changes, we will update the &quot;Last updated&quot; date at the top
            of this page. We encourage you to review this page periodically.
          </p>

          <h2 className="text-xl font-semibold text-slate-900">
            Contact
          </h2>
          <p>
            If you have questions about this policy, email us at{" "}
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
