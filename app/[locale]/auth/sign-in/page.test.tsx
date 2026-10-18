import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/auth/EmailOtpSignIn", () => ({
  default: ({ returnTo }: { returnTo: string }) => <div>Email OTP form: {returnTo}</div>,
}));

import SignInPage from "./page";

describe("Sign in account recovery guidance", () => {
  it("explains that the same email accesses existing plans and credits on another device", async () => {
    const html = renderToStaticMarkup(await SignInPage({
      searchParams: Promise.resolve({}),
    }));
    expect(html).toContain("Already purchased a plan or credits?");
    expect(html).toContain("same email");
    expect(html).toContain("not this device");
    expect(html).not.toContain("Restore Purchase");
  });

  it("passes the allowed account return target into the OTP flow", async () => {
    const html = renderToStaticMarkup(await SignInPage({
      searchParams: Promise.resolve({ returnTo: "/account" }),
    }));
    expect(html).toContain("Email OTP form: /account");
    expect(html).toContain("Sign in to your account");
  });

  it("passes a supported localized account target into the OTP flow", async () => {
    const html = renderToStaticMarkup(await SignInPage({
      searchParams: Promise.resolve({ returnTo: "/de/account" }),
    }));
    expect(html).toContain("Email OTP form: /de/account");
  });

  it("passes the dedicated checkout resume target into the OTP flow", async () => {
    const html = renderToStaticMarkup(await SignInPage({
      searchParams: Promise.resolve({ returnTo: "/pt-br/billing/checkout/resume" }),
    }));
    expect(html).toContain("Email OTP form: /pt-br/billing/checkout/resume");
  });

  it("does not forward an external return target", async () => {
    const html = renderToStaticMarkup(await SignInPage({
      searchParams: Promise.resolve({ returnTo: "https://evil.example" }),
    }));
    expect(html).toContain("Email OTP form: /");
    expect(html).not.toContain("evil.example");
  });
});
