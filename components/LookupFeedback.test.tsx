// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "@/messages/en.json";
import LookupFeedback from "./LookupFeedback";

const mocks = vi.hoisted(() => ({ session: vi.fn(), fetch: vi.fn() }));
vi.mock("@/lib/auth/client", () => ({ authClient: { useSession: mocks.session } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

function showSurvey() {
  render(
    <NextIntlClientProvider locale="en" timeZone="UTC" messages={messages}>
      <LookupFeedback lookupId="lookup-id" />
    </NextIntlClientProvider>,
  );
  fireEvent.click(screen.getByText("Quick survey · Get 1 extra lookup"));
}

describe("optional feature suggestion in the survey", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("NEXT_PUBLIC_LOOKUP_FEATURE_PROPOSALS_ENABLED", "true");
    vi.stubGlobal("fetch", mocks.fetch);
    mocks.session.mockReturnValue({ data: null, isPending: false });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("allows a signed-out visitor to claim a lookup without writing a suggestion", async () => {
    showSurvey();
    fireEvent.click(screen.getByText("Suggest a feature · 7 days of Plus if adopted"));
    expect(screen.getByRole("link", { name: "Sign in to suggest a feature" }).getAttribute("href"))
      .toBe("/auth/sign-in?returnTo=%2Faccount%23feature-suggestions");

    mocks.fetch.mockResolvedValueOnce(Response.json({ status: "granted" }));
    fireEvent.click(screen.getByLabelText("1 out of 5"));
    fireEvent.click(screen.getByRole("button", { name: "Submit survey" }));
    await screen.findByText("Thanks. You have 1 extra free lookup, valid until 00:00 UTC.");
    expect(JSON.parse(mocks.fetch.mock.calls[0][1].body)).toEqual({ lookupId: "lookup-id", rating: 1 });
    expect(screen.getByText("Suggest a feature · 7 days of Plus if adopted")).toBeTruthy();
  });

  it("sends a verified user's proposal independently of the survey", async () => {
    mocks.session.mockReturnValue({ data: { user: { id: "member", emailVerified: true } }, isPending: false });
    showSurvey();
    fireEvent.click(screen.getByText("Suggest a feature · 7 days of Plus if adopted"));
    const submit = screen.getByRole<HTMLButtonElement>("button", { name: "Send suggestion" });
    expect(submit.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("What would you like to do with ScanInsta?"), { target: { value: "Save several stories at once" } });
    fireEvent.change(screen.getByLabelText("What’s getting in your way today?"), { target: { value: "Each story takes another click" } });
    mocks.fetch.mockResolvedValueOnce(Response.json({ status: "submitted" }));
    fireEvent.click(submit);
    const status = await screen.findByRole("link", { name: "Check your suggestion" });
    expect(status.getAttribute("href")).toBe("/account#feature-suggestions");
    expect(mocks.fetch.mock.calls[0][0]).toBe("/api/feature-proposals");
    expect(JSON.parse(mocks.fetch.mock.calls[0][1].body)).toEqual({
      goal: "Save several stories at once", blocker: "Each story takes another click",
    });
  });
});
