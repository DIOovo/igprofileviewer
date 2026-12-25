// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ useSession: vi.fn(), useLocale: vi.fn(), pathname: "/" }));
vi.mock("@/lib/auth/client", () => ({
  authClient: { useSession: mocks.useSession },
}));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href, ...props }: any) => <a href={href} {...props}>{children}</a>,
  usePathname: () => mocks.pathname,
  useRouter: () => ({ replace: vi.fn() }),
}));

vi.mock("next-intl", async () => {
  const { getT } = await import("@/tests/intl-helpers");
  return {
    useTranslations: (ns: string) => getT(ns),
    useLocale: mocks.useLocale,
  };
});

import Header from "./Header";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.pathname = "/";
  mocks.useLocale.mockReturnValue("en");
});
afterEach(() => {
  cleanup();
  delete (window as { plausible?: unknown }).plausible;
});

describe("Header account navigation", () => {
  it("groups the six English viewer destinations in Tools in every layout", () => {
    mocks.useSession.mockReturnValue({ data: null, isPending: false });
    const { container } = render(<Header />);
    const expected = ["/", "/post-viewer", "/comment-viewer", "/highlights-viewer", "/anonymous-story-viewer", "/tagged-viewer"];
    const sections = [...container.querySelectorAll("nav[data-header-navigation]")];
    expect(sections).toHaveLength(3);
    for (const section of sections) {
      const tools = section.querySelector("details[data-header-tools]");
      expect(tools?.querySelector("summary")?.textContent).toBe("Tools");
      expect([...tools!.querySelectorAll("a")].map((link) => link.getAttribute("href"))).toEqual(expected);
      expect([...section.querySelectorAll(":scope > a")].map((link) => link.getAttribute("href")))
        .toEqual(expect.arrayContaining(["/#features", "/#how-it-works", "/#faq", "/blog", "/instapv-alternative"]));
      expect(section.querySelector('a[href="/pricing"]')).toBeNull();
    }
  });

  it("links to the InstaPV alternative page in all three navigation layouts", () => {
    mocks.useSession.mockReturnValue({ data: null, isPending: false });
    render(<Header />);
    const links = screen.getAllByRole("link", { name: "InstaPV Alternative" });
    expect(links).toHaveLength(3);
    expect(links.every((link) => link.getAttribute("href") === "/instapv-alternative")).toBe(true);
  });

  it("shows the Blog destination in every English menu and hides it in other locales", () => {
    mocks.useSession.mockReturnValue({ data: null, isPending: false });
    const { rerender } = render(<Header />);
    const links = screen.getAllByRole("link", { name: "Blog" });
    expect(links.map((link) => link.getAttribute("data-plausible-section")))
      .toEqual(["header_desktop", "header_menu", "header_mobile_menu"]);
    expect(links.every((link) => link.getAttribute("href") === "/blog")).toBe(true);

    mocks.useLocale.mockReturnValue("de");
    rerender(<Header />);
    expect(screen.queryByRole("link", { name: "Blog" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Tagged Viewer" })).toBeNull();
  });

  it("omits untranslated pages in all three Spanish header menus", () => {
    mocks.useSession.mockReturnValue({ data: null, isPending: false });
    mocks.useLocale.mockReturnValue("es");
    const { container } = render(<Header />);

    for (const section of ["header_desktop", "header_menu", "header_mobile_menu"]) {
      const hrefs = [...container.querySelectorAll(`nav a[data-plausible-section="${section}"]`)]
        .map((link) => link.getAttribute("href"));
      expect(hrefs).toContain("/anonymous-story-viewer");
      expect(hrefs).not.toContain("/post-viewer");
      expect(hrefs).not.toContain("/comment-viewer");
      expect(hrefs).not.toContain("/highlights-viewer");
      expect(hrefs).not.toContain("/instapv-alternative");
      expect(hrefs).not.toContain("/tagged-viewer");
    }
  });

  it("keeps Pricing directly available with the same text treatment on mobile and desktop", () => {
    mocks.useSession.mockReturnValue({ data: null, isPending: false });
    render(<Header />);
    const pricingLinks = screen.getAllByRole("link", { name: "Pricing" });
    expect(pricingLinks).toHaveLength(2);
    expect(pricingLinks.some((link) => link.classList.contains("sm:hidden"))).toBe(true);
    for (const link of pricingLinks) {
      expect(link.getAttribute("href")).toBe("/pricing");
      expect(link.classList.contains("text-slate-600")).toBe(true);
      expect(link.classList.contains("min-h-10")).toBe(true);
    }
  });
  it("uses My Account as the signed-out entry to the account sign-in flow", () => {
    mocks.useSession.mockReturnValue({ data: null, isPending: false });
    render(<Header />);
    expect(screen.getAllByRole("link", { name: "My Account" })
      .every((link) => link.getAttribute("href") === "/auth/sign-in?returnTo=/account")).toBe(true);
    expect(screen.queryByRole("link", { name: "Sign in" })).toBeNull();
  });

  it("keeps the current locale in the signed-out account return target", () => {
    mocks.useSession.mockReturnValue({ data: null, isPending: false });
    mocks.useLocale.mockReturnValue("de");
    render(<Header />);
    expect(screen.getAllByRole("link", { name: "My Account" })
      .every((link) => link.getAttribute("href") === "/auth/sign-in?returnTo=/de/account")).toBe(true);
  });

  it("links My Account directly to the account page for a signed-in user", () => {
    mocks.useSession.mockReturnValue({
      data: { user: { id: "provider-user-id", email: "member@example.com" } },
      isPending: false,
    });
    render(<Header />);
    expect(screen.getAllByRole("link", { name: "My Account" })
      .every((link) => link.getAttribute("href") === "/account")).toBe(true);
    expect(screen.queryByRole("link", { name: "Sign in" })).toBeNull();
  });

  it("never renders separate Sign in and My Account navigation labels together", () => {
    mocks.useSession.mockReturnValue({ data: null, isPending: true });
    render(<Header />);
    expect(screen.getAllByRole("link", { name: "My Account" }).length).toBeGreaterThan(0);
    expect(screen.queryByRole("link", { name: "Sign in" })).toBeNull();
  });

  it("sends Auth: Login Click from the header avatar when signed out", () => {
    mocks.useSession.mockReturnValue({ data: null, isPending: false });
    const plausibleMock = vi.fn();
    window.plausible = plausibleMock;
    render(<Header />);

    const avatar = screen.getAllByRole("link", { name: "My Account" })
      .find((link) => link.className.includes("sm:flex"));
    fireEvent.click(avatar!);

    expect(plausibleMock).toHaveBeenCalledTimes(1);
    expect(plausibleMock).toHaveBeenCalledWith("Auth: Login Click", {
      props: { locale: "en", source: "header" },
    });
  });

  it("sends Auth: Login Click from the mobile menu when signed out", () => {
    mocks.useSession.mockReturnValue({ data: null, isPending: false });
    const plausibleMock = vi.fn();
    window.plausible = plausibleMock;
    render(<Header />);

    const mobile = screen.getAllByRole("link", { name: "My Account" })
      .find((link) => link.className.includes("block"));
    fireEvent.click(mobile!);

    expect(plausibleMock).toHaveBeenCalledTimes(1);
    expect(plausibleMock).toHaveBeenCalledWith("Auth: Login Click", {
      props: { locale: "en", source: "mobile_menu" },
    });
  });

  it("does not send Auth: Login Click for a signed-in account link", () => {
    mocks.useSession.mockReturnValue({
      data: { user: { id: "provider-user-id", email: "member@example.com" } },
      isPending: false,
    });
    const plausibleMock = vi.fn();
    window.plausible = plausibleMock;
    render(<Header />);

    const links = screen.getAllByRole("link", { name: "My Account" });
    links.forEach((link) => fireEvent.click(link));

    expect(plausibleMock).not.toHaveBeenCalled();
  });
});


describe("Mobile menu dismissal", () => {
  it("opens either collapsed menu on mouse hover and keeps touch click available", () => {
    mocks.useSession.mockReturnValue({ data: null });
    const { container } = render(<><Header /><div data-testid="outside" /></>);
    const outside = screen.getByTestId("outside");
    const menus = Array.from(container.querySelectorAll<HTMLDetailsElement>("header details"))
      .filter((menu) => menu.querySelector(":scope > summary")?.textContent?.trim() === "Menu");

    expect(menus).toHaveLength(2);
    for (const menu of menus) {
      const summary = menu.querySelector("summary")!;
      fireEvent.pointerOver(summary, { pointerType: "mouse" });
      expect(menu.open).toBe(true);
      fireEvent.pointerOut(summary, { pointerType: "mouse", relatedTarget: menu.querySelector("nav") });
      expect(menu.open).toBe(true);
      fireEvent.pointerOut(menu.querySelector("nav")!, { pointerType: "mouse", relatedTarget: outside });
      expect(menu.open).toBe(false);

      fireEvent.pointerOver(summary, { pointerType: "touch" });
      expect(menu.open).toBe(false);
      fireEvent.click(summary);
      expect(menu.open).toBe(true);
      fireEvent.keyDown(summary, { key: "Escape" });
      expect(menu.open).toBe(false);
    }
  });

  it("closes outside without cancelling other controls, keeps internal blank space open, and closes links", () => {
    mocks.useSession.mockReturnValue({ data: null });
    const view = render(<><Header /><input aria-label="Outside input" /></>);
    const menu = view.container.querySelector<HTMLDetailsElement>('details.sm\\:hidden')!;
    menu.open = true;
    fireEvent.pointerDown(menu.querySelector("nav")!);
    fireEvent.click(menu.querySelector("nav")!);
    expect(menu.open).toBe(true);
    fireEvent.pointerDown(menu.querySelector("summary")!);
    expect(menu.open).toBe(true);
    const outside = screen.getByRole("textbox");
    const event = new Event("pointerdown", { bubbles: true, cancelable: true });
    outside.dispatchEvent(event);
    expect(menu.open).toBe(false);
    expect(event.defaultPrevented).toBe(false);
    menu.open = true;
    fireEvent.click(menu.querySelector("a")!);
    expect(menu.open).toBe(false);
  });

  it("closes the inner Tools group first with Escape and dismisses both menus on tool navigation", () => {
    mocks.useSession.mockReturnValue({ data: null });
    const { container } = render(<Header />);
    const menu = container.querySelector<HTMLDetailsElement>('details.sm\\:hidden')!;
    const tools = menu.querySelector<HTMLDetailsElement>("details[data-header-tools]")!;
    const tagged = tools.querySelector('a[href="/tagged-viewer"]')!;
    menu.open = true;
    tools.open = true;
    fireEvent.keyDown(tagged, { key: "Escape" });
    expect(tools.open).toBe(false);
    expect(menu.open).toBe(true);
    expect(document.activeElement).toBe(tools.querySelector("summary"));

    tools.open = true;
    fireEvent.click(tagged);
    expect(tools.open).toBe(false);
    expect(menu.open).toBe(false);
  });

  it("closes on Escape, route/locale changes and browser history navigation", () => {
    mocks.useSession.mockReturnValue({ data: null });
    const view = render(<Header />);
    const menu = view.container.querySelector<HTMLDetailsElement>('details.sm\\:hidden')!;
    menu.open = true;
    fireEvent.keyDown(document, { key: "Escape" });
    expect(menu.open).toBe(false);
    expect(document.activeElement).toBe(menu.querySelector("summary"));
    menu.open = true;
    mocks.pathname = "/pricing";
    view.rerender(<Header />);
    expect(menu.open).toBe(false);
    menu.open = true;
    mocks.useLocale.mockReturnValue("de");
    view.rerender(<Header />);
    expect(menu.open).toBe(false);
    for (const type of ["popstate", "hashchange"]) {
      menu.open = true;
      fireEvent(window, new Event(type));
      expect(menu.open).toBe(false);
    }
    const remove = vi.spyOn(document, "removeEventListener");
    view.unmount();
    expect(remove).toHaveBeenCalledWith("pointerdown", expect.any(Function));
    expect(remove).toHaveBeenCalledWith("keydown", expect.any(Function));
    remove.mockRestore();
  });
});
