// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  sendVerificationOtp: vi.fn(),
  signInEmailOtp: vi.fn(),
}));
vi.mock("@/lib/auth/client", () => ({
  authClient: {
    emailOtp: { sendVerificationOtp: mocks.sendVerificationOtp },
    signIn: { emailOtp: mocks.signInEmailOtp },
  },
}));

import EmailOtpSignIn from "./EmailOtpSignIn";

beforeEach(() => {
  vi.clearAllMocks();
  Object.defineProperty(window, "location", {
    value: { assign: vi.fn() },
    writable: true,
  });
});

afterEach(cleanup);

async function sendCode(email: string) {
  fireEvent.change(screen.getByLabelText("Email address"), { target: { value: email } });
  fireEvent.click(screen.getByRole("button", { name: "Send code" }));
  await waitFor(() =>
    expect(screen.getByLabelText("Verification code")).toBeTruthy(),
  );
}

describe("EmailOtpSignIn", () => {
  it("keeps the profile search anchor through successful OTP completion", async () => {
    mocks.sendVerificationOtp.mockResolvedValue({ error: null });
    mocks.signInEmailOtp.mockResolvedValue({ error: null });
    render(<EmailOtpSignIn returnTo="/de#search" />);
    await sendCode("member@example.com");
    fireEvent.change(screen.getByLabelText("Verification code"), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "Verify & sign in" }));
    await waitFor(() => expect(window.location.assign).toHaveBeenCalledWith("/auth/complete?returnTo=%2Fde%23search"));
  });

  it("sends a sign-in OTP for the entered email", async () => {
    mocks.sendVerificationOtp.mockResolvedValue({ error: null });

    render(<EmailOtpSignIn />);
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

    render(<EmailOtpSignIn />);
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

    render(<EmailOtpSignIn returnTo="/account" />);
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

    render(<EmailOtpSignIn returnTo="/de/account" />);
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

    render(<EmailOtpSignIn returnTo="/de/billing/checkout/resume" />);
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
    mocks.signInEmailOtp.mockResolvedValue({ error: { message: "invalid" } });

    render(<EmailOtpSignIn />);
    await sendCode("member@example.com");

    fireEvent.change(screen.getByLabelText("Verification code"), {
      target: { value: "000000" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Verify & sign in" }));

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByText("That verification code is invalid or expired.")).toBeTruthy();
    expect(window.location.assign).not.toHaveBeenCalled();
  });
});
