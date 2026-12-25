import Link from "next/link";
import { Link as LocalizedLink } from "@/i18n/navigation";
import Logo from "./Logo";
import { isNavigationLinkVisible } from "@/lib/i18n/published-pages";
import { site } from "@/lib/site";
import { getLocale, getTranslations } from "next-intl/server";

const FOOTER_LINK_KEYS = [
  { href: "/post-viewer", key: "postViewer" },
  { href: "/comment-viewer", key: "commentViewer" },
  { href: "/highlights-viewer", key: "highlightsViewer" },
  { href: "/anonymous-story-viewer", key: "anonymousStoryViewer" },
  { href: "/tagged-viewer", key: "taggedViewer" },
  { href: "/about", key: "about" },
  { href: "/privacy", key: "privacy" },
  { href: "/terms", key: "terms" },
  { href: "/guides", key: "guides" },
  { href: "/blog", key: "blog" },
  { href: "/vs", key: "comparisons" },
  { href: "/instapv-alternative", key: "instapvAlternative" },
  { href: "/contact", key: "contact" },
];

export default async function Footer() {
  const [t, tNav, locale] = await Promise.all([
    getTranslations("footer"),
    getTranslations("nav"),
    getLocale(),
  ]);
  const footerLinks = FOOTER_LINK_KEYS
    .filter(({ href }) => (locale === "en" || (href !== "/blog" && href !== "/vs" && href !== "/tagged-viewer")) && isNavigationLinkVisible(locale, href));

  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="container-page flex flex-col items-center justify-between gap-6 py-10 sm:flex-row sm:items-start">
        <div className="flex flex-col items-center gap-2 sm:items-start">
          <Logo />
          <p className="max-w-xs text-center text-sm text-slate-500 sm:text-left">
            {t("siteDescription")}
          </p>
          <a
            href={`mailto:${site.email}`}
            className="text-sm font-medium text-slate-600 transition-colors hover:text-slate-900"
          >
            {site.email}
          </a>
        </div>

        <nav className="flex flex-wrap items-center justify-center gap-x-6 gap-y-3 sm:justify-end">
          {footerLinks.map((link) => {
            const FooterLink = link.key === "guides" ? Link : LocalizedLink;
            return (
              <FooterLink
                key={link.href}
                href={link.href}
                data-plausible-click={`footer_${link.key}`}
                data-plausible-section="footer_navigation"
                className="text-sm font-medium text-slate-600 transition-colors hover:text-slate-900"
              >
                {link.key === "blog" ? "Blog"
                  : link.key === "comparisons" ? "Compare viewers"
                  : link.key in { postViewer: 1, commentViewer: 1, highlightsViewer: 1, anonymousStoryViewer: 1, taggedViewer: 1 }
                    ? tNav(link.key as any)
                    : t(link.key as any)}
              </FooterLink>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-slate-100">
        <div className="container-page flex flex-col items-center justify-between gap-2 py-5 text-center sm:flex-row sm:text-left">
          <p className="text-xs text-slate-400">
            {t("copyright", { year: new Date().getFullYear(), name: site.name })}
          </p>
          <p className="max-w-md text-xs text-slate-400">
            {t("independentTool", { name: site.name })}
          </p>
        </div>
        <div className="container-page flex flex-wrap items-center justify-center gap-4 pb-6">
          <a
            href="https://findly.tools/scaninsta?utm_source=scaninsta"
            target="_blank"
            rel="noopener noreferrer"
            data-plausible-click="outbound_findly"
            data-plausible-section="footer_badges"
          >
            <img
              src="https://findly.tools/badges/findly-tools-badge-light.svg"
              alt={t("featuredFindly")}
              width="175"
              height="55"
              loading="lazy"
              decoding="async"
            />
          </a>
          <a
            href="https://www.toolpilot.ai/"
            target="_blank"
            rel="noopener noreferrer"
            data-plausible-click="outbound_toolpilot"
            data-plausible-section="footer_badges"
          >
            <img
              src="/badges/toolpilot-badge.png"
              alt={t("featuredToolPilot")}
              width="175"
              height="39"
              className="h-auto"
              loading="lazy"
              decoding="async"
            />
          </a>
          <a
            href="https://wired.business"
            target="_blank"
            rel="noopener noreferrer"
            data-plausible-click="outbound_wired_business"
            data-plausible-section="footer_badges"
          >
            <img
              src="https://wired.business/badge0-white.svg"
              alt={t("featuredWired")}
              width="200"
              height="54"
            />
          </a>
          <a
            href="https://submitaitools.org"
            target="_blank"
            rel="noopener noreferrer"
            data-plausible-click="outbound_submitaitools"
            data-plausible-section="footer_badges"
          >
            <img
              src="https://submitaitools.org/static_submitaitools/images/submitaitools.png"
              alt={t("featuredSubmitAITools")}
              width="200"
              height="60"
              style={{ borderRadius: "10px", width: "200px", height: "60px" }}
            />
          </a>
        </div>
      </div>
    </footer>
  );
}
