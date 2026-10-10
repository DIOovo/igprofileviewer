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

  it("reports an unavailable widget after two seconds without initialization", () => {
    vi.useFakeTimers();
    const onUnavailable = vi.fn();
    render(createElement(TurnstileWidget, {
      siteKey: "site-key",
      onTokenChange: vi.fn(),
      onUnavailable,
    }));
    act(() => { vi.advanceTimersByTime(1_999); });
    expect(onUnavailable).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(2); });
    expect(onUnavailable).toHaveBeenCalledTimes(1);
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
