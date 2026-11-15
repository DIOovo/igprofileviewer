// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("next-intl", async () => {
  const { getT } = await import("@/tests/intl-helpers");
  return { useTranslations: (ns: string) => getT(ns) };
});
import ErrorState from "./ErrorState";
import AccountLookupNotice from "./AccountLookupNotice";
afterEach(cleanup);
describe("account lookup explanations", () => {
  it("explains privacy as a result rather than a system failure", () => {
    render(<ErrorState code="PRIVATE" />);
    expect(screen.getByRole("status").textContent).toContain("cannot bypass");
    expect(screen.queryByRole("alert")).toBeNull();
  });
  it("does not claim an unconfirmed account was deleted", () => {
    render(<AccountLookupNotice code="ACCOUNT_NOT_FOUND" />);
    expect(screen.getByRole("status").textContent).toContain("Check the username");
  });
  it("preserves uncertainty when the provider cannot distinguish privacy from availability", () => {
    render(<AccountLookupNotice code="PRIVATE_OR_UNAVAILABLE" />);
    expect(screen.getByRole("status").textContent).toContain("can’t confirm which");
  });
  it("does not describe a temporary provider outage as a missing account", () => {
    render(<ErrorState code="UPSTREAM_UNAVAILABLE" />);
    expect(screen.getByRole("status").textContent).toContain("does not confirm");
  });
  it("keeps technical failures on the existing retry path", () => {
    render(<ErrorState code="NETWORK_ERROR" onRetry={() => {}} />);
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try Again" })).toBeTruthy();
  });
});
