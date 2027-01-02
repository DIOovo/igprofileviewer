// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next-intl", async () => {
  const { getT } = await import("@/tests/intl-helpers");
  return { useTranslations: (ns: string) => getT(ns), useLocale: () => "en" };
});
vi.mock("next/link", () => ({
  default: ({ href, children, onNavigate }: {
    href: string | { pathname: string; query: { post: string } };
    children: string;
    onNavigate?: () => void;
  }) => (
    <a href={typeof href === "string" ? href : href.pathname + "?post=" + encodeURIComponent(href.query.post)} onClick={(event) => {
      event.preventDefault();
      onNavigate?.();
    }}>{children}</a>
  ),
}));

vi.mock("./TurnstileWidget", () => ({
  default: ({ onTokenChange }: { onTokenChange: (token: string) => void }) => (
    <button type="button" onClick={() => onTokenChange("fresh-token")}>Verify</button>
  ),
}));
vi.mock("./MediaImage", () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));

import CommentViewerTool from "./CommentViewerTool";
import { commentsToCsv } from "@/lib/comments/export";

const comment = {
  id: "comment-1",
  text: "First public comment",
  url: null,
  author: { username: "first-user", displayName: null, avatarUrl: null, verified: false },
  publishedAt: "2026-10-29T10:00:00Z",
  likeCount: 3,
  replyCount: 1,
  likedByCreator: false,
};

describe("CommentViewerTool", () => {
  const showModal = HTMLDialogElement.prototype.showModal;
  const close = HTMLDialogElement.prototype.close;

  beforeEach(() => {
    vi.stubGlobal("crypto", { randomUUID: vi.fn(() => "22222222-2222-4222-8222-222222222222") });
    sessionStorage.clear();
    HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    HTMLDialogElement.prototype.close = function () {
      this.open = false;
      this.dispatchEvent(new Event("close"));
    };
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    HTMLDialogElement.prototype.showModal = showModal;
    HTMLDialogElement.prototype.close = close;
  });

  it("switches sort and appends a cursor page without duplicating comments", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ siteKey: "site-key" }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        ok: true,
        postUrl: "https://www.instagram.com/p/ABC/",
        sort: "recent",
        comments: [comment],
        total: 20,
        page: 1,
        hasMore: true,
        nextPageToken: "signed-page-two",
      }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        ok: true,
        postUrl: "https://www.instagram.com/p/ABC/",
        sort: "recent",
        comments: [comment, { ...comment, id: "comment-2", text: "Second public comment", author: { ...comment.author, username: "second-user" } }],
        total: 20,
        page: 2,
        hasMore: false,
        nextPageToken: null,
      }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    render(<CommentViewerTool />);

    await screen.findByRole("button", { name: "Verify" });
    fireEvent.change(screen.getByLabelText("Paste an Instagram post or Reel link"), {
      target: { value: "https://www.instagram.com/p/ABC/" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Recent" }));
    fireEvent.click(screen.getByRole("button", { name: "Verify" }));
    fireEvent.click(screen.getByRole("button", { name: "View Comments" }));

    expect(await screen.findByText("First public comment")).toBeTruthy();
    const firstBody = JSON.parse(String((fetchMock.mock.calls[1][1] as RequestInit).body));
    expect(firstBody).toMatchObject({
      sort: "recent",
      billingMode: "free",
      operationId: "22222222-2222-4222-8222-222222222222",
    });

    fireEvent.click(screen.getByRole("button", { name: "Verify" }));
    fireEvent.click(screen.getByRole("button", { name: "Load More — 5 Credits" }));
    expect(await screen.findByText("Second public comment")).toBeTruthy();
    expect(screen.getAllByText("First public comment")).toHaveLength(1);
    const secondBody = JSON.parse(String((fetchMock.mock.calls[2][1] as RequestInit).body));
    expect(secondBody).toEqual({ pageToken: "signed-page-two", turnstileToken: "fresh-token" });
  });

  it("reuses the initial operation ID after an unknown network response", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ siteKey: "site-key" }), { status: 200 }))
      .mockRejectedValueOnce(new Error("response lost"))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        ok: true,
        postUrl: "https://www.instagram.com/p/ABC/",
        sort: "top",
        comments: [comment],
        total: 1,
        page: 1,
        hasMore: false,
        nextPageToken: null,
      }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    render(<CommentViewerTool />);
    await screen.findByRole("button", { name: "Verify" });
    fireEvent.change(screen.getByLabelText("Paste an Instagram post or Reel link"), {
      target: { value: "https://www.instagram.com/p/ABC/" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Verify" }));
    fireEvent.click(screen.getByRole("button", { name: "View Comments" }));
    await screen.findByText("Comments are temporarily unavailable. Try again with a fresh verification.");

    fireEvent.click(screen.getByRole("button", { name: "Verify" }));
    fireEvent.click(screen.getByRole("button", { name: "View Comments" }));
    await waitFor(() => expect(screen.getByText("First public comment")).toBeTruthy());
    const operations = fetchMock.mock.calls.slice(1).map(([, init]) => JSON.parse(String((init as RequestInit).body)).operationId);
    expect(operations).toEqual([
      "22222222-2222-4222-8222-222222222222",
      "22222222-2222-4222-8222-222222222222",
    ]);
  });

  it("requires an explicit user choice before retrying a used free preview with Credits", async () => {
    vi.stubGlobal("crypto", {
      randomUUID: vi.fn()
        .mockReturnValueOnce("22222222-2222-4222-8222-222222222222")
        .mockReturnValue("33333333-3333-4333-8333-333333333333"),
    });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ siteKey: "site-key" }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        ok: false,
        error: {
          code: "FREE_COMMENT_DAILY_LIMIT_REACHED",
          message: "Your daily free comment lookup has already been used. Choose 5 Credits to continue.",
        },
      }), { status: 429 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        ok: true,
        postUrl: "https://www.instagram.com/p/ABC/",
        sort: "top",
        comments: [comment],
        total: 1,
        page: 1,
        hasMore: false,
        nextPageToken: null,
      }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    render(<CommentViewerTool />);

    await screen.findByRole("button", { name: "Verify" });
    fireEvent.change(screen.getByLabelText("Paste an Instagram post or Reel link"), {
      target: { value: "https://www.instagram.com/p/ABC/" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Verify" }));
    fireEvent.click(screen.getByRole("button", { name: "View Comments" }));

    fireEvent.click(await screen.findByRole("button", { name: "Close" }));
    const useCredits = screen.getByRole("button", { name: "Use 5 Credits instead" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    fireEvent.click(useCredits);
    expect(screen.getByRole("button", { name: "5 Credits" }).getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: "Verify" }));
    fireEvent.click(screen.getByRole("button", { name: "View Comments" }));
    expect(await screen.findByText("First public comment")).toBeTruthy();

    const freeBody = JSON.parse(String((fetchMock.mock.calls[1][1] as RequestInit).body));
    const paidBody = JSON.parse(String((fetchMock.mock.calls[2][1] as RequestInit).body));
    expect(freeBody).toMatchObject({ billingMode: "free" });
    expect(paidBody).toMatchObject({ billingMode: "credits" });
    expect(paidBody.operationId).not.toBe(freeBody.operationId);
  });
  it("hands loaded comments to the export page without repeating the lookup", async () => {
    const postUrl = "https://www.instagram.com/p/ABC/";
    const fetchMock = vi.fn((url: string) => Promise.resolve(Response.json(
      url === "/api/turnstile/config" ? { siteKey: "site-key" } : {
        ok: true, postUrl, sort: "recent", comments: [comment], total: 16, page: 1,
        hasMore: true, nextPageToken: "signed-page-two",
      },
    )));
    vi.stubGlobal("fetch", fetchMock);
    const viewer = render(<CommentViewerTool initialPostUrl={postUrl} />);
    fireEvent.click(await screen.findByRole("button", { name: "Verify" }));
    fireEvent.click(screen.getByRole("button", { name: "View Comments" }));
    const link = await screen.findByRole("link", { name: "Export" });
    expect(link.getAttribute("href")).toBe("/instagram-comments-export?post=" + encodeURIComponent(postUrl));
    fireEvent.click(link);
    viewer.unmount();

    render(<CommentViewerTool exportMode initialPostUrl={postUrl} />);
    expect(await screen.findByText("First public comment")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Download CSV" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Download Excel" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Load More — 5 Credits" })).toBeTruthy();
    expect(fetchMock.mock.calls.map(([url]) => url).filter((url) => url === "/api/comments")).toHaveLength(1);
  });

  it("escapes spreadsheet formulas, embedded quotes and Unicode in CSV", () => {
    const value = commentsToCsv([{ ...comment, text: "  =HYPERLINK(\"url\")\n你好" }]);
    expect(value).toContain("\"'  =HYPERLINK(\"\"url\"\")\n你好\"");
    expect(value).toContain('"2026-10-29T10:00:00Z",3,1,');
    expect(value.charCodeAt(0)).toBe(0xFEFF);
  });
});
