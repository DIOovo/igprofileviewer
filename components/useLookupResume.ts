"use client";
import { useEffect, useState } from "react";
import { consumeToolLookupIntent, saveToolLookupIntent, type LookupTool } from "@/lib/auth/tool-lookup-intent";
import { trackPvuv } from "@/lib/pvuv/client";
export function useLookupResume(tool: LookupTool, locale: string, signedIn: boolean, restore: (value: string) => void) {
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    if (!signedIn) return;
    const username = consumeToolLookupIntent(tool, locale);
    if (!username) return;
    restore(username);
    setRestored(true);
    trackPvuv("lookup_login_return", { tool, signed_in: true });
  }, [signedIn, tool, locale, restore]);
  return { restored, remember: (value: string, forLogin = false) => (!signedIn || forLogin) && saveToolLookupIntent(tool, locale, value) };
}
