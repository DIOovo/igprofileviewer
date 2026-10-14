import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.[jt]sx?$/.test(entry.name) && !/\.test\.[jt]sx?$/.test(entry.name)
      ? [path]
      : [];
  });
}

describe("GA4 and profile lookup privacy", () => {
  it("loads and configures GA4 once in the shared layout without custom PII events", () => {
    const root = process.cwd();
    const sources = ["app", "components", "lib"]
      .flatMap((directory) => sourceFiles(join(root, directory)));
    const trackingSources = sources.filter((path) =>
      /\bgtag\s*\(|dataLayer\.push/.test(readFileSync(path, "utf8")),
    );
    expect(trackingSources).toEqual([join(root, "app/[locale]/layout.tsx")]);

    const layout = readFileSync(join(root, "app/[locale]/layout.tsx"), "utf8");
    expect(layout.match(/googletagmanager\.com\/gtag\/js/g)).toHaveLength(1);
    expect(layout.match(/gtag\('config',/g)).toHaveLength(1);
    expect(layout).toContain('G-QMNV0DGB8R');
    expect(layout).not.toMatch(/username|profile_url|turnstileToken|email|phone/);
  });
});
