// @vitest-environment jsdom

vi.mock("./useChatgptOffer", () => ({ useChatgptOffer: () => ({ eligible: false, remaining: 0 }), ChatgptOfferNotice: () => null }));

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next-intl", async () => {
  const { getT } = await import("@/tests/intl-helpers");
  return {
    useTranslations: (ns: string) => getT(ns),
    useLocale: () => "en",
  };
});

vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ fill: _fill, ...props }: Record<string, unknown>) => <img {...props} alt={String(props.alt ?? "")} />,
}));
vi.mock("./TurnstileWidget", () => ({
  default: ({ action, onTokenChange }: { action: string; onTokenChange: (token: string) => void }) => (
    <button type="button" onClick={() => onTokenChange(`${action}-fresh-token`)}>Verify {action}</button>
  ),
}));
vi.mock("./PaymentMethodChoice", () => ({
  default: ({ onChange }: { onChange: (method: "pass") => void }) => (
    <button type="button" onClick={() => onChange("pass")}>Use pass</button>
  ),
  createPassOperationId: (method: string) => method === "pass"
    ? "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee"
    : undefined,
  notifyEntitlementsChanged: () => undefined,
}));
vi.mock("@/lib/auth/client", () => ({
  authClient: { useSession: () => ({ data: null }) },
}));

import HighlightsViewerTool from "./HighlightsViewerTool";

describe("HighlightsViewerTool", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const url = input.toString();
      if (url === "/api/turnstile/config") return new Response(JSON.stringify({ siteKey: "site-key" }), { status: 200 });
      if (url === "/api/highlights") return new Response(JSON.stringify({ ok: true, username: "nasa", highlights: [{ id: "123", title: "Space", coverUrl: null, itemCount: 1 }] }), { status: 200 });
      if (url === "/api/highlights/detail") return new Response(JSON.stringify({ ok: true, highlightId: "123", items: [{ id: "story", mediaUrl: "https://example.com/media.jpg", thumbnailUrl: "https://example.com/thumb.jpg", mediaType: "image", publishedAt: "2026-08-14T20:01:26.000Z", durationSeconds: null, caption: null, authorUsername: "nasa", authorDisplayName: "NASA", authorAvatarUrl: null, authorVerified: true }] }), { status: 200 });
      throw new Error(`Unexpected request: ${url}`);
    }));
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("fills an example username without querying Highlights", async () => {
    render(<HighlightsViewerTool />);
    await screen.findByRole("button", { name: "Verify highlights_viewer" });

    fireEvent.click(screen.getByRole("button", { name: "@nasawebb" }));

    expect((screen.getByLabelText("Enter an Instagram username") as HTMLInputElement).value).toBe("nasawebb");
    expect((fetch as ReturnType<typeof vi.fn>).mock.calls.flat()).not.toContain("/api/highlights");
  });

  it("uses a new detail verification before calling the detail route", async () => {
    render(<HighlightsViewerTool />);
    fireEvent.change(screen.getByLabelText("Enter an Instagram username"), { target: { value: "@NASA" } });
    fireEvent.click(await screen.findByRole("button", { name: "Verify highlights_viewer" }));
    fireEvent.click(screen.getByRole("button", { name: "View Highlights" }));
    const highlight = await screen.findByRole("button", { name: /Space/ });
    fireEvent.click(highlight);

    const detailVerification = await screen.findByRole("button", { name: "Verify highlight_detail" });
    const callsBefore = (fetch as ReturnType<typeof vi.fn>).mock.calls.filter(([url]) => url === "/api/highlights/detail");
    expect(callsBefore).toHaveLength(0);
    fireEvent.click(detailVerification);
    const media = await screen.findByAltText("Public media in Space");
    expect(media.getAttribute("src")).toBe("https://example.com/media.jpg");

    const detailCall = (fetch as ReturnType<typeof vi.fn>).mock.calls.find(([url]) => url === "/api/highlights/detail");
    expect(JSON.parse(String((detailCall?.[1] as RequestInit).body))).toEqual({
      highlightId: "123",
      turnstileToken: "highlight_detail-fresh-token",
      paymentMethod: "credits",
    });
    await waitFor(() => expect(screen.getByRole("button", { name: "Verify highlights_viewer" })).toBeTruthy());
  });

  it("uses the list Pass operation for the first detail instead of creating a second charge", async () => {
    render(<HighlightsViewerTool />);
    fireEvent.click(screen.getByRole("button", { name: "Credits" }));
    fireEvent.click(screen.getByRole("button", { name: "Use pass" }));
    fireEvent.change(screen.getByLabelText("Enter an Instagram username"), { target: { value: "@NASA" } });
    fireEvent.click(await screen.findByRole("button", { name: "Verify highlights_viewer" }));
    fireEvent.click(screen.getByRole("button", { name: "View Highlights" }));
    fireEvent.click(await screen.findByRole("button", { name: /Space/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Verify highlight_detail" }));
    await screen.findByAltText("Public media in Space");

    const calls = (fetch as ReturnType<typeof vi.fn>).mock.calls;
    const listCall = calls.find(([url]) => url === "/api/highlights");
    const detailCall = calls.find(([url]) => url === "/api/highlights/detail");
    const listBody = JSON.parse(String((listCall?.[1] as RequestInit).body));
    const detailBody = JSON.parse(String((detailCall?.[1] as RequestInit).body));
    expect(listBody).toMatchObject({
      paymentMethod: "pass",
      operationId: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
    });
    expect(detailBody).toMatchObject({
      paymentMethod: "pass",
      operationId: listBody.operationId,
      username: "nasa",
      highlightId: "123",
    });
  });
});
