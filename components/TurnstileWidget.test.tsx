// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import TurnstileWidget from "./TurnstileWidget";

vi.mock("next/script", async () => {
  const React = await import("react");
  return {
    default: ({ onError, onReady }: { onError: () => void; onReady: () => void }) =>
      React.createElement("div", null,
        React.createElement("button", { onClick: onError }, "Fail script load"),
        React.createElement("button", { onClick: onReady }, "Initialize widget"),
      ),
  };
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  delete window.turnstile;
});

describe("TurnstileWidget", () => {
  it("reports script loading failure once and clears any token", () => {
    const onUnavailable = vi.fn();
    const onTokenChange = vi.fn();
    render(createElement(TurnstileWidget, {
      siteKey: "site-key",
      onTokenChange,
      onUnavailable,
    }));
    fireEvent.click(screen.getByRole("button", { name: "Fail script load" }));
    fireEvent.click(screen.getByRole("button", { name: "Fail script load" }));
    expect(onUnavailable).toHaveBeenCalledTimes(1);
    expect(onTokenChange).toHaveBeenCalledWith(null);
  });

  it("allows slow script initialization but fails closed after ten seconds", () => {
    vi.useFakeTimers();
    const onUnavailable = vi.fn();
    render(createElement(TurnstileWidget, {
      siteKey: "site-key",
      onTokenChange: vi.fn(),
      onUnavailable,
    }));
    act(() => { vi.advanceTimersByTime(2_100); });
    expect(onUnavailable).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(7_900); });
    expect(onUnavailable).toHaveBeenCalledTimes(1);
  });

  it("accepts a Turnstile script that initializes after the previous two-second deadline", () => {
    vi.useFakeTimers();
    const onUnavailable = vi.fn();
    Object.assign(window, {
      turnstile: { render: vi.fn(() => "widget-delayed"), remove: vi.fn() },
    });
    render(createElement(TurnstileWidget, {
      siteKey: "site-key",
      onTokenChange: vi.fn(),
      onUnavailable,
    }));
    act(() => { vi.advanceTimersByTime(3_000); });
    fireEvent.click(screen.getByRole("button", { name: "Initialize widget" }));
    act(() => { vi.advanceTimersByTime(8_000); });
    expect(onUnavailable).not.toHaveBeenCalled();
    expect(screen.getByRole("status").textContent).toContain("Complete the verification");
  });

  it("reports a widget initialization error", () => {
    const onUnavailable = vi.fn();
    Object.assign(window, {
      turnstile: {
        render: vi.fn(() => { throw new Error("widget failed"); }),
        remove: vi.fn(),
      },
    });
    render(createElement(TurnstileWidget, {
      siteKey: "site-key",
      onTokenChange: vi.fn(),
      onUnavailable,
    }));
    fireEvent.click(screen.getByRole("button", { name: "Initialize widget" }));
    expect(onUnavailable).toHaveBeenCalledTimes(1);
  });

  it("builds the ready message from subject by default", () => {
    Object.assign(window, {
      turnstile: { render: vi.fn(() => "widget-1"), remove: vi.fn() },
    });
    render(createElement(TurnstileWidget, {
      siteKey: "site-key",
      subject: "post",
      onTokenChange: vi.fn(),
      onUnavailable: vi.fn(),
    }));
    fireEvent.click(screen.getByRole("button", { name: "Initialize widget" }));
    expect(screen.getByRole("status").textContent).toBe(
      "Complete the verification to view a post.",
    );
  });

  it("prefers readyMessage over the subject-based copy", () => {
    Object.assign(window, {
      turnstile: { render: vi.fn(() => "widget-1"), remove: vi.fn() },
    });
    render(createElement(TurnstileWidget, {
      siteKey: "site-key",
      subject: "Stories",
      readyMessage: "Complete the verification to view stories.",
      onTokenChange: vi.fn(),
      onUnavailable: vi.fn(),
    }));
    fireEvent.click(screen.getByRole("button", { name: "Initialize widget" }));
    expect(screen.getByRole("status").textContent).toBe(
      "Complete the verification to view stories.",
    );
  });
});
