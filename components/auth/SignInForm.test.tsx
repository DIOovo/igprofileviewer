// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "@/messages/en.json";
import es from "@/messages/es.json";

const mocks = vi.hoisted(() => ({
  sendVerificationOtp: vi.fn(),
  signInEmailOtp: vi.fn(),
  signInSocial: vi.fn(),
  track: vi.fn(),
}));
vi.mock("@/lib/pvuv/client", () => ({ trackPvuv: mocks.track }));
vi.mock("@/lib/auth/client", () => ({
  authClient: {
    emailOtp: { sendVerificationOtp: mocks.sendVerificationOtp },
    signIn: { emailOtp: mocks.signInEmailOtp, social: mocks.signInSocial },
  },
}));

import SignInForm from "./SignInForm";

beforeEach(() => {
  vi.clearAllMocks();
  Object.defineProperty(window, "location", {
    value: {
      assign: vi.fn(),
      href: "https://scaninsta.com/auth/sign-in",
      origin: "https://scaninsta.com",
    },
    writable: true,
  });
});

afterEach(cleanup);

function renderSignIn(props: ComponentProps<typeof SignInForm> = {}, locale: "en" | "es" = "en") {
  render(
    <NextIntlClientProvider locale={locale} timeZone="UTC" messages={locale === "es" ? es : en}>
      <SignInForm {...props} />
    </NextIntlClientProvider>,
  );
}

async function sendCode(email: string) {
  fireEvent.change(screen.getByLabelText("Email address"), { target: { value: email } });
  fireEvent.click(screen.getByRole("button", { name: "Send code" }));
  await waitFor(() =>
    expect(screen.getByLabelText("Verification code")).toBeTruthy(),
  );
}

describe("SignInForm", () => {
  it("keeps email sign-in usable when Google is disabled", async () => {
    mocks.sendVerificationOtp.mockResolvedValue({ error: null });
    renderSignIn();
    expect(screen.queryByRole("button", { name: "Continue with Google" })).toBeNull();
    await sendCode("member@example.com");
  });

  it.each(["/es#search", "/es/billing/checkout/resume"] as const)(
    "preserves %s through Google sign-in and offers email on cancellation",
    async (returnTo) => {
      mocks.signInSocial.mockResolvedValue({ data: { url: "https://accounts.google.com/" }, error: null });
      renderSignIn({ googleEnabled: true, returnTo }, "es");
      fireEvent.click(screen.getByRole("button", { name: es.auth.continueWithGoogle }));
      expect(mocks.signInSocial).toHaveBeenCalledWith({
        provider: "google",
        callbackURL: `https://scaninsta.com/auth/complete?returnTo=${encodeURIComponent(returnTo)}`,
        errorCallbackURL: `https://scaninsta.com/es/auth/sign-in?returnTo=${encodeURIComponent(returnTo)}&google=failed`,
      });
      await screen.findByRole("button", { name: es.auth.continueWithGoogle });
      expect(screen.getByLabelText(es.auth.emailLabel)).toBeTruthy();
    },
  );

  it("keeps email usable if Google cannot start", async () => {
    mocks.signInSocial.mockRejectedValue(new Error("Could not reach the provider"));
    mocks.sendVerificationOtp.mockResolvedValue({ error: null });
    renderSignIn({ googleEnabled: true });
    fireEvent.click(screen.getByRole("button", { name: en.auth.continueWithGoogle }));
    expect((await screen.findByRole("alert")).textContent).toBe(en.auth.googleSignInError);
    await sendCode("member@example.com");
  });

  it("shows email and Google retry options after an unsuccessful Google callback", () => {
    renderSignIn({ googleEnabled: true, googleRedirectError: true });
    expect(screen.getByRole("alert").textContent).toBe(en.auth.googleSignInError);
    expect(screen.getByRole("button", { name: en.auth.continueWithGoogle })).toBeTruthy();
    expect(screen.getByRole("button", { name: en.auth.sendCode })).toBeTruthy();
  });

  it("keeps the profile search anchor through successful OTP completion", async () => {
    mocks.sendVerificationOtp.mockResolvedValue({ error: null });
    mocks.signInEmailOtp.mockResolvedValue({ error: null });
    renderSignIn({ returnTo: "/de#search" });
    await sendCode("member@example.com");
    fireEvent.change(screen.getByLabelText("Verification code"), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "Verify & sign in" }));
    await waitFor(() => expect(window.location.assign).toHaveBeenCalledWith("/auth/complete?returnTo=%2Fde%23search"));
    expect(mocks.track.mock.calls).toEqual([
      ["login_otp_send", { outcome: "started", locale: "en", source: "lookup", tool: "profile" }],
      ["login_otp_send", { outcome: "success", locale: "en", source: "lookup", tool: "profile" }],
      ["login_otp_verify", { outcome: "started", locale: "en", source: "lookup", tool: "profile" }],
      ["login_otp_verify", { outcome: "success", locale: "en", source: "lookup", tool: "profile" }],
    ]);
  });

  it("sends a sign-in OTP for the entered email", async () => {
    mocks.sendVerificationOtp.mockResolvedValue({ error: null });

    renderSignIn();
    await sendCode("member@example.com");

    expect(mocks.sendVerificationOtp).toHaveBeenCalledTimes(1);
    expect(mocks.sendVerificationOtp).toHaveBeenCalledWith({
      email: "member@example.com",
      type: "sign-in",
    });
    // Enters the OTP phase.
    expect(screen.getByText(/We sent a verification code to/)).toBeTruthy();
  });

  it("verifies with the email and entered OTP then navigates to /auth/complete", async () => {
    mocks.sendVerificationOtp.mockResolvedValue({ error: null });
    mocks.signInEmailOtp.mockResolvedValue({ error: null });

    renderSignIn();
    await sendCode("member@example.com");

    fireEvent.change(screen.getByLabelText("Verification code"), {
      target: { value: "123456" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Verify & sign in" }));

    await waitFor(() =>
      expect(mocks.signInEmailOtp).toHaveBeenCalledWith({
        email: "member@example.com",
        otp: "123456",
      }),
    );
    expect(window.location.assign).toHaveBeenCalledWith("/auth/complete");
  });

  it("returns the My Account sign-in flow to /account through auth completion", async () => {
    mocks.sendVerificationOtp.mockResolvedValue({ error: null });
    mocks.signInEmailOtp.mockResolvedValue({ error: null });

    renderSignIn({ returnTo: "/account" });
    await sendCode("member@example.com");
    fireEvent.change(screen.getByLabelText("Verification code"), {
      target: { value: "123456" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Verify & sign in" }));

    await waitFor(() =>
      expect(window.location.assign).toHaveBeenCalledWith(
        "/auth/complete?returnTo=%2Faccount",
      ),
    );
  });

  it("preserves a localized account target through auth completion", async () => {
    mocks.sendVerificationOtp.mockResolvedValue({ error: null });
    mocks.signInEmailOtp.mockResolvedValue({ error: null });

    renderSignIn({ returnTo: "/de/account" });
    await sendCode("member@example.com");
    fireEvent.change(screen.getByLabelText("Verification code"), {
      target: { value: "123456" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Verify & sign in" }));

    await waitFor(() =>
      expect(window.location.assign).toHaveBeenCalledWith(
        "/auth/complete?returnTo=%2Fde%2Faccount",
      ),
    );
  });

  it("continues a saved checkout through the auth completion route", async () => {
    mocks.sendVerificationOtp.mockResolvedValue({ error: null });
    mocks.signInEmailOtp.mockResolvedValue({ error: null });

    renderSignIn({ returnTo: "/de/billing/checkout/resume" });
    await sendCode("member@example.com");
    fireEvent.change(screen.getByLabelText("Verification code"), {
      target: { value: "123456" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Verify & sign in" }));

    await waitFor(() =>
      expect(window.location.assign).toHaveBeenCalledWith(
        "/auth/complete?returnTo=%2Fde%2Fbilling%2Fcheckout%2Fresume",
      ),
    );
  });

  it("shows a validation error when the code is rejected", async () => {
    mocks.sendVerificationOtp.mockResolvedValue({ error: null });
    mocks.signInEmailOtp.mockRejectedValue(Object.assign(new Error("invalid"), { status: 400 }));

    renderSignIn();
    await sendCode("member@example.com");

    fireEvent.change(screen.getByLabelText("Verification code"), {
      target: { value: "000000" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Verify & sign in" }));

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByText("That verification code is invalid or expired.")).toBeTruthy();
    expect(window.location.assign).not.toHaveBeenCalled();
    expect(mocks.track).toHaveBeenLastCalledWith("login_otp_verify", {
      outcome: "failed", locale: "en", source: "sign_in", error_category: "rejected",
    });
  });

  it("shows localized send errors and tracks only a controlled failure category", async () => {
    mocks.sendVerificationOtp.mockRejectedValue(new Error("Provider details"));
    renderSignIn({ returnTo: "/es#search" }, "es");
    fireEvent.change(screen.getByLabelText(es.auth.emailLabel), { target: { value: "member@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: es.auth.sendCode }));
    expect((await screen.findByRole("alert")).textContent).toBe(es.auth.sendCodeError);
    expect(mocks.track).toHaveBeenLastCalledWith("login_otp_send", {
      outcome: "failed", locale: "es", source: "lookup", tool: "profile", error_category: "request_error",
    });
  });
});
