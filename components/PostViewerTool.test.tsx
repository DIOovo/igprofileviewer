// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const passMocks = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ fill: _fill, ...props }: Record<string, unknown>) => <img {...props} alt={String(props.alt ?? "")} />,
}));
vi.mock("next-intl", async () => {
  const { getT } = await import("@/tests/intl-helpers");
  return { useTranslations: (ns: string) => getT(ns), useLocale: () => "en" };
});
vi.mock("./TurnstileWidget", () => ({
  default: ({ onTokenChange }: { onTokenChange: (token: string) => void }) => (
    <button type="button" onClick={() => onTokenChange("fresh-token")}>Verify</button>
  ),
}));
vi.mock("./PaymentMethodChoice", () => ({
  default: ({ onChange }: { onChange: (method: "pass") => void }) => (
    <button type="button" onClick={() => onChange("pass")}>Use pass</button>
  ),
  createPassOperationId: (...args: unknown[]) => passMocks.create(...args),
  notifyEntitlementsChanged: () => undefined,
}));
vi.mock("@/lib/auth/client", () => ({
  authClient: { useSession: () => ({ data: null }) },
}));

import PostViewerTool from "./PostViewerTool";

describe("PostViewerTool Pass retry", () => {
  beforeEach(() => {
    passMocks.create.mockReset();
    passMocks.create.mockReturnValue("aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee");
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("fills a public post URL without submitting the lookup", async () => {
    const fetchMock = vi.fn(async () => Response.json({ siteKey: "site-key" }));
    vi.stubGlobal("fetch", fetchMock);
    render(<PostViewerTool />);
    await screen.findByRole("button", { name: "Verify" });

    fireEvent.click(screen.getByRole("button", { name: "@nasahubble" }));

    expect((screen.getByLabelText("Paste an Instagram post link") as HTMLInputElement).value)
      .toBe("https://www.instagram.com/p/DhTCEx6Frq1/");
    expect(fetchMock.mock.calls.flat()).not.toContain("/api/post");
  });

  it("reuses the same logical operation ID after a lost network response", async () => {
    const success = {
      ok: true,
      post: {
        id: "post", url: "https://instagram.com/p/abc/", caption: null,
        thumbnailUrl: null, mediaUrl: null, mediaType: "image",
        authorUsername: "nasa", authorDisplayName: "NASA", publishedAt: null,
        likeCount: 1, commentCount: 2,
      },
    };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ freeTierEnabled: true }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ siteKey: "site-key" }), { status: 200 }))
      .mockRejectedValueOnce(new Error("response lost"))
      .mockResolvedValueOnce(new Response(JSON.stringify(success), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    render(<PostViewerTool />);

    await screen.findByRole("button", { name: "Verify" });
    fireEvent.click(screen.getByRole("button", { name: "Credits" }));
    fireEvent.click(screen.getByRole("button", { name: "Use pass" }));
    fireEvent.change(screen.getByLabelText("Paste an Instagram post link"), {
      target: { value: "https://www.instagram.com/p/abc/" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Verify" }));
    fireEvent.click(screen.getByRole("button", { name: "View Post" }));
    await screen.findByText("The post provider is temporarily unavailable.");

    fireEvent.click(screen.getByRole("button", { name: "Verify" }));
    fireEvent.click(screen.getByRole("button", { name: "View Post" }));
    expect(within(await screen.findByRole("article")).getByText("@nasa")).toBeTruthy();

    const calls = fetchMock.mock.calls.filter(([url]) => url === "/api/post");
    expect(calls).toHaveLength(2);
    const bodies = calls.map(([, init]) => JSON.parse(String((init as RequestInit).body)));
    expect(bodies[0].operationId).toBe("aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee");
    expect(bodies[1].operationId).toBe(bodies[0].operationId);
    expect(passMocks.create).toHaveBeenCalledTimes(1);
  });

  it("plays returned video media and optimizes its poster", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ freeTierEnabled: true }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ siteKey: "site-key" }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        ok: true,
        post: {
          id: "reel", url: "https://instagram.com/reel/abc/", caption: null,
          thumbnailUrl: "https://scontent-lga3-1.cdninstagram.com/v/poster.jpg",
          mediaUrl: "https://example.com/reel.mp4", mediaType: "video",
          authorUsername: "nasa", authorDisplayName: "NASA", publishedAt: null,
          likeCount: 1, commentCount: 2,
        },
      }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    render(<PostViewerTool />);

    await screen.findByRole("button", { name: "Verify" });
    fireEvent.change(screen.getByLabelText("Paste an Instagram post link"), {
      target: { value: "https://www.instagram.com/reel/abc/" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Verify" }));
    fireEvent.click(screen.getByRole("button", { name: "View Post" }));

    const video = await screen.findByLabelText("Public Instagram video by @nasa");
    expect(video.getAttribute("src")).toBe("https://example.com/reel.mp4");
    expect(video.getAttribute("poster")).toContain("/_next/image?url=");
  });

  it("uses original image media ahead of its thumbnail", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ freeTierEnabled: true }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ siteKey: "site-key" }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        ok: true,
        post: {
          id: "photo", url: "https://instagram.com/p/abc/", caption: null,
          thumbnailUrl: "https://example.com/thumb.jpg",
          mediaUrl: "https://example.com/original.jpg", mediaType: "image",
          authorUsername: "nasa", authorDisplayName: "NASA", publishedAt: null,
          likeCount: 1, commentCount: 2,
        },
      }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    render(<PostViewerTool />);

    await screen.findByRole("button", { name: "Verify" });
    fireEvent.change(screen.getByLabelText("Paste an Instagram post link"), {
      target: { value: "https://www.instagram.com/p/abc/" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Verify" }));
    fireEvent.click(screen.getByRole("button", { name: "View Post" }));

    expect((await screen.findByAltText("Public Instagram post by @nasa")).getAttribute("src"))
      .toBe("https://example.com/original.jpg");
  });
});
