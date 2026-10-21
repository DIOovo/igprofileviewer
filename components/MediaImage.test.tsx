// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/image", () => ({
  default: ({ fill: _fill, ...props }: Record<string, unknown>) => (
    createElement("img", { ...props, alt: String(props.alt ?? "") })
  ),
}));

import MediaImage from "./MediaImage";

afterEach(cleanup);

describe("MediaImage", () => {
  it("uses the Next.js image pipeline and replaces a failed image with a stable fallback", () => {
    render(
      <div className="relative">
        <MediaImage
          src="https://scontent-lga3-1.cdninstagram.com/v/media.jpg"
          alt="Public media"
          fill
        />
      </div>,
    );

    const image = screen.getByRole("img", { name: "Public media" });
    expect(image.getAttribute("unoptimized")).toBeNull();
    fireEvent.error(image);

    expect(screen.getByRole("img", { name: "Public media" }).tagName).toBe("SPAN");
  });

  it("resets the fallback when the media URL changes", () => {
    const { rerender } = render(
      <MediaImage
        src="https://scontent-lga3-1.cdninstagram.com/v/one.jpg"
        alt="Public media"
        fill
      />,
    );
    fireEvent.error(screen.getByRole("img", { name: "Public media" }));

    rerender(
      <MediaImage
        src="https://scontent-lga3-1.cdninstagram.com/v/two.jpg"
        alt="Public media"
        fill
      />,
    );

    expect(screen.getByRole("img", { name: "Public media" }).tagName).toBe("IMG");
  });
});
