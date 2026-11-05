// @vitest-environment jsdom

import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import PlausibleClickTracker from "./PlausibleClickTracker";

afterEach(() => {
  delete (window as { plausible?: unknown }).plausible;
});

describe("PlausibleClickTracker", () => {
  it("tracks only explicitly marked clicks without reading visible or input text", () => {
    const plausible = vi.fn();
    window.plausible = plausible;
    document.documentElement.lang = "de";

    render(
      <>
        <PlausibleClickTracker />
        <input defaultValue="private@example.com" />
        <button data-plausible-click="profile_lookup_submit" data-plausible-section="profile_tool">
          <span>View @private-input</span>
        </button>
        <button>Untracked</button>
      </>,
    );

    fireEvent.click(screen.getByText("View @private-input"));
    fireEvent.click(screen.getByText("Untracked"));

    expect(plausible).toHaveBeenCalledTimes(1);
    expect(plausible).toHaveBeenCalledWith("UI: Click", {
      props: {
        target: "profile_lookup_submit",
        section: "profile_tool",
        path: "/",
        locale: "de",
      },
    });
    expect(JSON.stringify(plausible.mock.calls)).not.toContain("private@example.com");
    expect(JSON.stringify(plausible.mock.calls)).not.toContain("@private-input");
  });
});
