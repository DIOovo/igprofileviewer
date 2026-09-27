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
  it("shows Sign in and hides My Account for a signed-out visitor", () => {
    mocks.useSession.mockReturnValue({ data: null, isPending: false });
    render(<Header />);
    expect(screen.getByRole("link", { name: "Sign in" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "My Account" })).toBeNull();
  });

  it("shows My Account and hides Sign in for a signed-in user", () => {
    mocks.useSession.mockReturnValue({
      data: { user: { id: "provider-user-id", email: "member@example.com" } },
      isPending: false,
    });
    render(<Header />);
    expect(screen.getByRole("link", { name: "My Account" }).getAttribute("href"))
      .toBe("/account");
    expect(screen.queryByRole("link", { name: "Sign in" })).toBeNull();
  });
});
