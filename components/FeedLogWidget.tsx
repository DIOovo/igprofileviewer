"use client";

import { useEffect } from "react";

const FEEDLOG_BASE_URL = "https://gaoheyang.feedlog.ai";

// The component lives in the root layout and stays mounted across client-side
// navigations, so the SDK is initialized exactly once per page load. The flag
// guards against React Strict Mode's double-invoked effects in development.
let initialized = false;

export default function FeedLogWidget() {
  useEffect(() => {
    if (initialized) return;
    initialized = true;

    // Dynamic import keeps the ~11 KB SDK out of the initial bundle and defers
    // loading until after hydration, so it never blocks SSR or main-content render.
    void import("@feedlog/widget").then(({ createWidget }) => {
      createWidget({ baseUrl: FEEDLOG_BASE_URL, theme: "auto" });
    });
  }, []);

  return null;
}