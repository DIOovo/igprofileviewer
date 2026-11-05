"use client";

import { useEffect } from "react";
import { TRACKING_EVENTS, trackPlausible } from "@/lib/tracking";

/**
 * Tracks only elements explicitly marked with data-plausible-click. This keeps
 * user-entered usernames, post URLs, email addresses, and dynamic result data
 * out of analytics while still exposing the site's important click paths.
 */
export default function PlausibleClickTracker() {
  useEffect(() => {
    function handleClick(event: MouseEvent) {
      if (!(event.target instanceof Element)) return;
      const element = event.target.closest<HTMLElement>("[data-plausible-click]");
      if (!element || element.getAttribute("aria-disabled") === "true") return;

      const target = element.dataset.plausibleClick;
      if (!target) return;

      trackPlausible(TRACKING_EVENTS.uiClick, {
        target,
        section: element.dataset.plausibleSection ?? "unknown",
        path: window.location.pathname,
        locale: document.documentElement.lang || "en",
      });
    }

    document.addEventListener("click", handleClick);
    return () => document.removeEventListener("click", handleClick);
  }, []);

  return null;
}
