import Link from "next/link";
import Logo from "./Logo";
import { site } from "@/lib/site";

const FOOTER_LINKS = [
  { href: "/post-viewer", label: "Post Viewer" },
  { href: "/highlights-viewer", label: "Highlights Viewer" },
  { href: "/anonymous-story-viewer", label: "Anonymous Story Viewer" },
  { href: "/about", label: "About" },
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
  { href: "/guides", label: "Guides" },
  { href: "/contact", label: "Contact" },
];

export default function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="container-page flex flex-col items-center justify-between gap-6 py-10 sm:flex-row sm:items-start">
        <div className="flex flex-col items-center gap-2 sm:items-start">
          <Logo />
          <p className="max-w-xs text-center text-sm text-slate-500 sm:text-left">
            A browser tool for viewing publicly available Instagram profile
            information.
          </p>
          <a
            href={`mailto:${site.email}`}
            className="text-sm font-medium text-slate-600 transition-colors hover:text-slate-900"
          >
            {site.email}
          </a>
        </div>

        <nav className="flex flex-wrap items-center justify-center gap-x-6 gap-y-3 sm:justify-end">
          {FOOTER_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="text-sm font-medium text-slate-600 transition-colors hover:text-slate-900"
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </div>

      <div className="border-t border-slate-100">
        <div className="container-page flex flex-col items-center justify-between gap-2 py-5 text-center sm:flex-row sm:text-left">
          <p className="text-xs text-slate-400">
            © {new Date().getFullYear()} {site.name}. All rights reserved.
          </p>
          <p className="max-w-md text-xs text-slate-400">
            {site.name} is an independent tool and is not affiliated with,
            endorsed by, or sponsored by Instagram or Meta.
          </p>
        </div>
        <div className="container-page flex flex-wrap items-center justify-center gap-4 pb-6">
          <a
            href="https://findly.tools/scaninsta?utm_source=scaninsta"
            target="_blank"
            rel="noopener noreferrer"
          >
            <img
              src="https://findly.tools/badges/findly-tools-badge-light.svg"
              alt="Featured on Findly.tools"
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
          >
            <img
              src="/badges/toolpilot-badge.png"
              alt="Featured on ToolPilot.ai"
              width="175"
              className="h-auto"
              loading="lazy"
              decoding="async"
            />
          </a>
          <a
            href="https://wired.business"
            target="_blank"
            rel="noopener noreferrer"
          >
            <img
              src="https://wired.business/badge0-white.svg"
              alt="Featured on Wired Business"
              width="200"
              height="54"
            />
          </a>
          <a
            href="https://submitaitools.org"
            target="_blank"
            rel="noopener noreferrer"
          >
            <img
              src="https://submitaitools.org/static_submitaitools/images/submitaitools.png"
              alt="Submit AI Tools"
              style={{ borderRadius: "10px", width: "200px", height: "60px" }}
            />
          </a>
        </div>
      </div>
    </footer>
  );
}
