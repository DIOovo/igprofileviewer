// @vitest-environment jsdom

import { cleanup, render, screen, within } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import BottomCTA from "./BottomCTA";
import ComparisonTable from "./ComparisonTable";
import FeatureCards from "./FeatureCards";
import Header from "./Header";
import WhyChooseUs from "./WhyChooseUs";

afterEach(cleanup);

describe("homepage freemium copy", () => {
  it("describes features as free to start", () => {
    const { container } = render(createElement(FeatureCards));
    expect(container.textContent).toContain(
      "A focused set of tools for viewing public Instagram profiles — free to start, right in your browser.",
    );
    expect(container.textContent).not.toContain("free and in your browser");
  });

  it("states the Why Choose free allowance", () => {
    render(createElement(WhyChooseUs));
    expect(screen.getByRole("heading", { name: "Free to Start" })).toBeTruthy();
    expect(screen.getByText(/Run up to 3 lookups a day/)).toBeTruthy();
  });

  it("links the comparison price row to pricing", () => {
    render(createElement(ComparisonTable));
    const row = screen.getByText("Price").closest("tr")!;
    expect(within(row).getByText("Free tier")).toBeTruthy();
    expect(within(row).getByRole("link", { name: "See plans" }).getAttribute("href"))
      .toBe("/pricing");
    expect(within(row).getByText("Free or paid")).toBeTruthy();
  });

  it("renders the updated CTA with a pricing link", () => {
    render(createElement(BottomCTA));
    expect(screen.getByRole("heading", { name: "Start free — no signup" })).toBeTruthy();
    expect(screen.getByText("3 lookups a day, free · no card required")).toBeTruthy();
    expect(screen.getByRole("link", { name: "See pricing →" }).getAttribute("href"))
      .toBe("/pricing");
  });

  it("places a crawlable Pricing link in the header", () => {
    render(createElement(Header));
    expect(screen.getAllByRole("link", { name: "Pricing" }).every((link) => link.getAttribute("href") === "/pricing"))
      .toBe(true);
  });
});
