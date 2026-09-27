import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/auth/EmailOtpSignIn", () => ({
  default: () => <div>Email OTP form</div>,
}));

import SignInPage from "./page";

describe("Sign in account recovery guidance", () => {
  it("explains that the same email accesses existing plans and credits on another device", () => {
    const html = renderToStaticMarkup(<SignInPage />);
    expect(html).toContain("Already purchased a plan or credits?");
    expect(html).toContain("same email");
    expect(html).toContain("not this device");
    expect(html).not.toContain("Restore Purchase");
  });
});
