// @vitest-environment jsdom

import { fireEvent, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { describe, expect, it } from "vitest";
import ProfileAvatar from "./ProfileAvatar";

describe("ProfileAvatar", () => {
  it("shows a generic fallback when the avatar URL is absent", () => {
    render(createElement(ProfileAvatar, { username: "minimal", url: null }));
    expect(screen.getByLabelText("minimal avatar unavailable")).toBeTruthy();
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
});
