// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import MediaVideo, { optimizedPosterUrl } from "./MediaVideo";

describe("MediaVideo", () => {
  afterEach(cleanup);

  it("routes an external poster through the existing Next image optimizer", () => {
    render(
      <MediaVideo
        src="https://example.com/story.mp4"
        poster="https://scontent-lga3-1.cdninstagram.com/v/thumb.jpg?token=signed"
        label="Public story video"
      />,
    );

    const video = screen.getByLabelText("Public story video");
    expect(video.getAttribute("poster")).toBe(
      optimizedPosterUrl("https://scontent-lga3-1.cdninstagram.com/v/thumb.jpg?token=signed"),
    );
  });

  it("shows a stable fallback after video loading fails", () => {
    render(
      <MediaVideo
        src="https://example.com/story.mp4"
        label="Public story video"
      />,
    );

    fireEvent.error(screen.getByLabelText("Public story video"));
    expect(screen.getByRole("img", { name: "Public story video" })).toBeTruthy();
  });
});
