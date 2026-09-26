// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  magicLink: vi.fn(),
}));
vi.mock("@/lib/auth/client", () => ({
  authClient: { signIn: { magicLink: mocks.magicLink } },
}));

import MagicLinkSignIn from "./MagicLinkSignIn";

afterEach(cleanup);

describe("MagicLinkSignIn", () => {
  it("submits via authClient.signIn.magicLink with the email and callbackURL", async () => {
    mocks.magicLink.mockResolvedValue({ error: null });

    render(<MagicLinkSignIn />);
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "member@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send Magic Link" }));

    expect(mocks.magicLink).toHaveBeenCalledTimes(1);
    expect(mocks.magicLink).toHaveBeenCalledWith({
      email: "member@example.com",
      callbackURL: "/auth/complete",
    });
  });

  it("shows a success message after the link is sent", async () => {
    mocks.magicLink.mockResolvedValue({ error: null });

    render(<MagicLinkSignIn />);
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "member@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send Magic Link" }));

    expect(await screen.findByRole("status")).toBeTruthy();
  });
});