import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  isAdEnabled: vi.fn(),
  profileExample: vi.fn(),
}));

vi.mock("@/lib/ads", () => ({ isAdEnabled: mocks.isAdEnabled }));
vi.mock("@/components/ProfileExample", () => ({
  default: mocks.profileExample,
}));

import HomePage, { revalidate } from "./page";
import * as pageModule from "./page";

describe("home page ISR shell", () => {
  it("uses a 24-hour ISR window and renders the example into HTML", async () => {
    mocks.isAdEnabled.mockReturnValue(false);
    mocks.profileExample.mockResolvedValue(createElement("div", null, "Provider example card"));

    const html = renderToStaticMarkup(await HomePage());

    expect(revalidate).toBe(86_400);
    expect("dynamic" in pageModule).toBe(false);
    expect(html).toContain("See what you get");
    expect(html).toContain("Provider example card");
    expect(html).not.toContain("Loading example");
    expect(html.indexOf("See what you get")).toBeLessThan(html.indexOf("How it works"));
    expect(html).not.toContain("Advertisement");
    expect(html).not.toContain('class="mt-10"');
  });
});
