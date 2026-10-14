// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next-intl", async () => {
  const { getT } = await import("@/tests/intl-helpers");
  return {
    useTranslations: (ns: string) => getT(ns),
    useLocale: () => "en",
  };
});

import ProfileAvatar from "./ProfileAvatar";

afterEach(cleanup);

describe("ProfileAvatar", () => {
  it("shows a generic fallback when the avatar URL is absent", () => {
    render(createElement(ProfileAvatar, { username: "minimal", url: null }));
    expect(screen.getByLabelText("minimal avatar unavailable")).toBeTruthy();
  });

  it("shows a generic fallback when the avatar URL is empty", () => {
    render(createElement(ProfileAvatar, { username: "minimal", url: "" }));
    expect(screen.getByLabelText("minimal avatar unavailable")).toBeTruthy();
  });

  it("attempts the observed Instagram CDN host through the optimizer, then falls back on error", () => {
    render(
      createElement(ProfileAvatar, {
        username: "kjdriven",
        url: "https://scontent-ham3-1.cdninstagram.com/v/avatar.jpg?oe=abcdef",
      }),
    );
    const image = screen.getByAltText("kjdriven avatar") as HTMLImageElement;
    expect(image.src).toContain("/_next/image?");
    expect(image.src).toContain("scontent-ham3-1.cdninstagram.com");
    expect(screen.queryByLabelText("kjdriven avatar unavailable")).toBeNull();
    fireEvent.error(image);
    expect(screen.getByLabelText("kjdriven avatar unavailable")).toBeTruthy();
  });

  it("replaces an image with the fallback after a render error", () => {
    render(
      createElement(ProfileAvatar, {
        username: "broken",
        url: "https://example.com/broken.jpg",
      }),
    );
    fireEvent.error(screen.getByAltText("broken avatar"));
    expect(screen.getByLabelText("broken avatar unavailable")).toBeTruthy();
  });

  it("tries a changed avatar URL after an earlier load error", async () => {
    const firstUrl = "https://example.com/first.jpg";
    const secondUrl = "https://example.com/second.jpg";
    const view = render(
      createElement(ProfileAvatar, { username: "changed", url: firstUrl }),
    );
    fireEvent.error(screen.getByAltText("changed avatar"));
    expect(screen.getByLabelText("changed avatar unavailable")).toBeTruthy();

    view.rerender(
      createElement(ProfileAvatar, { username: "changed", url: secondUrl }),
    );
    await waitFor(() => {
      expect((screen.getByAltText("changed avatar") as HTMLImageElement).src).toBe(
        secondUrl,
      );
    });
  });
});
