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

vi.mock("./TurnstileWidget", () => ({
  default: ({ onTokenChange, action }: { onTokenChange: (token: string) => void; action: string }) => (
    <button type="button" data-testid="verify" data-action={action} onClick={() => onTokenChange("fresh-token")}>Verify</button>
  ),
}));
vi.mock("./PaymentMethodChoice", () => ({
  default: () => null,
  createPassOperationId: (method: string) => method === "pass"
    ? "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee"
    : undefined,
  notifyEntitlementsChanged: () => undefined,
}));
vi.mock("@/lib/auth/client", () => ({
  authClient: { useSession: () => ({ data: null }) },
}));

import AnonymousStoryViewerTool from "./AnonymousStoryViewerTool";

const active = {
  ok: true,
  status: "ACTIVE_STORIES",
  account: { username: "nasa" },
  stories: [
    { id: "image", mediaType: "image", mediaUrl: "https://example.com/story.jpg", thumbnailUrl: null, durationSeconds: null, publishedAt: "2026-10-04T12:20:21.000Z", caption: null, author: { username: "nasa", displayName: "NASA", verified: true } },
    { id: "video", mediaType: "video", mediaUrl: "https://example.com/story.mp4", thumbnailUrl: "https://example.com/thumb.jpg", durationSeconds: 8.5, publishedAt: null, caption: null, author: null },
  ],
};

describe("AnonymousStoryViewerTool", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("uses a fresh Turnstile token and loads the whole Story tray once", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ freeTierEnabled: true }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ siteKey: "site-key" }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(active), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    render(<AnonymousStoryViewerTool />);

    expect((await screen.findByTestId("verify")).getAttribute("data-action")).toBe("anonymous_story_viewer");
    fireEvent.change(screen.getByLabelText("Enter a public username"), { target: { value: "@NASA" } });
    fireEvent.click(screen.getByTestId("verify"));
    fireEvent.click(screen.getByRole("button", { name: "View Stories" }));

    await screen.findByText("1 of 2");
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[2][0]).toBe("/api/stories");
    expect(JSON.parse(String(fetchMock.mock.calls[2][1]?.body))).toEqual({
      username: "@NASA", turnstileToken: "fresh-token", billingMode: "free",
    });
    expect(screen.getByRole("img", { name: "Public Instagram Story image from @nasa" })).toBeTruthy();
  });

  it("switches image and video Stories locally without another API request", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ freeTierEnabled: true }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ siteKey: "site-key" }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(active), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    render(<AnonymousStoryViewerTool />);
    await screen.findByTestId("verify");
    fireEvent.change(screen.getByLabelText("Enter a public username"), { target: { value: "nasa" } });
    fireEvent.click(screen.getByTestId("verify"));
    fireEvent.click(screen.getByRole("button", { name: "View Stories" }));
    await screen.findByText("1 of 2");
    fireEvent.click(screen.getByRole("button", { name: "Next Story" }));
    expect(await screen.findByText("2 of 2")).toBeTruthy();
    expect(screen.getByLabelText("Public Instagram Story video from @nasa")).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("renders the friendly empty state", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ freeTierEnabled: true }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ siteKey: "site-key" }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true, status: "NO_ACTIVE_STORIES", account: { username: "instagram" }, stories: [] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    render(<AnonymousStoryViewerTool />);
    await screen.findByTestId("verify");
    fireEvent.change(screen.getByLabelText("Enter a public username"), { target: { value: "instagram" } });
    fireEvent.click(screen.getByTestId("verify"));
    fireEvent.click(screen.getByRole("button", { name: "View Stories" }));
    await waitFor(() => expect(screen.getByText("No active public stories were found for this account.")).toBeTruthy());
  });
});
