// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import AdSlot from "./AdSlot";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("AdSlot", () => {
  it("renders nothing when no ad client is configured", () => {
    vi.stubEnv("NEXT_PUBLIC_ADSENSE_CLIENT", "");
    const { container } = render(
      createElement(AdSlot, { variant: "leaderboard" }),
    );
    expect(container.querySelector('[aria-label="Advertisement"]')).toBeNull();
    expect(screen.queryByText("Advertisement")).toBeNull();
  });

  it("renders the placeholder when an ad client is configured", () => {
    vi.stubEnv("NEXT_PUBLIC_ADSENSE_CLIENT", "ca-pub-0000000000000000");
    render(createElement(AdSlot, { variant: "leaderboard" }));
    expect(screen.getByLabelText("Advertisement")).toBeTruthy();
  });
});