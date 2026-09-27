// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ useSession: vi.fn() }));
vi.mock("@/lib/auth/client", () => ({
  authClient: { useSession: mocks.useSession },
}));

import Header from "./Header";

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("Header account navigation", () => {
  it("uses My Account as the signed-out entry to the account sign-in flow", () => {
    mocks.useSession.mockReturnValue({ data: null, isPending: false });
    render(<Header />);
    expect(screen.getByRole("link", { name: "My Account" }).getAttribute("href"))
      .toBe("/auth/sign-in?returnTo=/account");
    expect(screen.queryByRole("link", { name: "Sign in" })).toBeNull();
  });

  it("links My Account directly to the account page for a signed-in user", () => {
    mocks.useSession.mockReturnValue({
      data: { user: { id: "provider-user-id", email: "member@example.com" } },
      isPending: false,
    });
    render(<Header />);
    expect(screen.getByRole("link", { name: "My Account" }).getAttribute("href"))
      .toBe("/account");
    expect(screen.queryByRole("link", { name: "Sign in" })).toBeNull();
  });

  it("never renders separate Sign in and My Account navigation labels together", () => {
    mocks.useSession.mockReturnValue({ data: null, isPending: true });
    render(<Header />);
    expect(screen.getAllByRole("link", { name: "My Account" })).toHaveLength(1);
    expect(screen.queryByRole("link", { name: "Sign in" })).toBeNull();
  });
});
