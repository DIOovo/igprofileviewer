import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import en from "@/messages/en.json";
import de from "@/messages/de.json";
import es from "@/messages/es.json";
import ptBr from "@/messages/pt-br.json";

const authMessages: Record<string, Record<string, string>> = {
  en: en.auth, de: de.auth, es: es.auth, "pt-br": ptBr.auth,
};

vi.mock("@/components/auth/EmailOtpSignIn", () => ({
  default: ({ returnTo }: { returnTo: string }) => <div>Email OTP form: {returnTo}</div>,
}));
vi.mock("next-intl/server", () => ({
  getTranslations: vi.fn(async ({ locale }: { locale: string }) => (key: string) => authMessages[locale][key]),
}));

import SignInPage from "./page";

describe("Sign in account recovery guidance", () => {
  it("explains that the same email accesses existing plans and credits on another device", async () => {
    const html = renderToStaticMarkup(await SignInPage({
      params: Promise.resolve({ locale: "en" }),
      searchParams: Promise.resolve({}),
    }));
    expect(html).toContain("Already purchased a plan or credits?");
    expect(html).toContain("same email");
    expect(html).toContain("not this device");
    expect(html).not.toContain("Restore Purchase");
    expect(html).toContain("Sign in and get 1 welcome Pass");
    expect(html).toContain("Comment Viewer uses Credits.");
    expect(html).toContain("No credit card required.");
  });

  it("passes the allowed account return target into the OTP flow", async () => {
    const html = renderToStaticMarkup(await SignInPage({
      params: Promise.resolve({ locale: "en" }),
      searchParams: Promise.resolve({ returnTo: "/account" }),
    }));
    expect(html).toContain("Email OTP form: /account");
    expect(html).toContain("Sign in to your account");
    expect(html).not.toContain(en.auth.returnToLookup);
  });

  it("passes a supported localized account target into the OTP flow", async () => {
    const html = renderToStaticMarkup(await SignInPage({
      params: Promise.resolve({ locale: "de" }),
      searchParams: Promise.resolve({ returnTo: "/de/account" }),
    }));
    expect(html).toContain("Email OTP form: /de/account");
    expect(html).toContain("Anmelden und 1 Willkommens-Pass erhalten");
  });

  it("passes the dedicated checkout resume target into the OTP flow", async () => {
    const html = renderToStaticMarkup(await SignInPage({
      params: Promise.resolve({ locale: "pt-br" }),
      searchParams: Promise.resolve({ returnTo: "/pt-br/billing/checkout/resume" }),
    }));
    expect(html).toContain("Email OTP form: /pt-br/billing/checkout/resume");
  });

  it("does not forward an external return target", async () => {
    const html = renderToStaticMarkup(await SignInPage({
      params: Promise.resolve({ locale: "en" }),
      searchParams: Promise.resolve({ returnTo: "https://evil.example" }),
    }));
    expect(html).toContain("Email OTP form: /");
    expect(html).not.toContain("evil.example");
  });

  it("explains the lookup return in the current language", async () => {
    const html = renderToStaticMarkup(await SignInPage({
      params: Promise.resolve({ locale: "es" }),
      searchParams: Promise.resolve({ returnTo: "/es#search" }),
    }));
    expect(html).toContain(es.auth.signInTitle);
    expect(html).toContain(es.auth.returnToLookup);
    expect(html).toContain("Email OTP form: /es#search");
  });
});
