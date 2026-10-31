// @vitest-environment jsdom

import { cleanup, render, screen, within } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/client", () => ({
  authClient: { useSession: () => ({ data: null, isPending: false }) },
}));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href, ...props }: any) => createElement("a", { href, ...props }, children),
  usePathname: () => "/",
  useRouter: () => ({ replace: vi.fn() }),
}));

vi.mock("next-intl", async () => {
  const { getT } = await import("@/tests/intl-helpers");
  return {
    useTranslations: (ns: string) => getT(ns),
    useLocale: () => "en",
  };
});

vi.mock("next-intl/server", async () => {
  const { getT } = await import("@/tests/intl-helpers");
  return {
    getTranslations: (ns: string) => Promise.resolve(getT(ns)),
    getLocale: () => Promise.resolve("en"),
  };
});

import BottomCTA from "./BottomCTA";
import ComparisonTable from "./ComparisonTable";
import FeatureCards from "./FeatureCards";
import Header from "./Header";
import WhyChooseUs from "./WhyChooseUs";

afterEach(cleanup);

describe("homepage freemium copy", () => {
  it("describes features as free to start", async () => {
    const element = await FeatureCards({});
    const { container } = render(element as any);
    expect(container.textContent).toContain(
      "A focused set of tools for viewing public Instagram profiles — free to start, right in your browser.",
    );
    expect(container.textContent).not.toContain("free and in your browser");
  });

  it("states the Why Choose free allowance", async () => {
    const element = await WhyChooseUs({});
    render(element as any);
    expect(screen.getByRole("heading", { name: "Free to Start" })).toBeTruthy();
    expect(screen.getByText(/1 free lookup per tool per UTC day/)).toBeTruthy();
  });

  it("links the comparison price row to pricing", async () => {
    const element = await ComparisonTable({});
    render(element as any);
    const row = screen.getByText("Price").closest("tr")!;
    expect(within(row).getByText("Free daily")).toBeTruthy();
    expect(within(row).getByRole("link", { name: "See plans" }).getAttribute("href"))
      .toBe("/pricing");
    expect(within(row).getByText("Free or paid")).toBeTruthy();
  });

  it("renders the updated CTA with a pricing link", () => {
    render(createElement(BottomCTA));
    expect(screen.getByRole("heading", { name: "Start free — sign in to ScanInsta" })).toBeTruthy();
    expect(screen.getByText("1 free lookup per tool per UTC day · Sign in required")).toBeTruthy();
    expect(screen.getByRole("link", { name: "See pricing →" }).getAttribute("href"))
      .toBe("/pricing");
  });

  it("places a crawlable Pricing link in the header", () => {
    render(createElement(Header));
    expect(screen.getAllByRole("link", { name: "Pricing" }).every((link) => link.getAttribute("href") === "/pricing"))
      .toBe(true);
  });
});
