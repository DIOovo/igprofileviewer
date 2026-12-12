// @vitest-environment jsdom
import { renderHook, waitFor, cleanup, act } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useChatgptOffer } from "./useChatgptOffer";
afterEach(() => { cleanup(); vi.unstubAllGlobals(); delete window.pvuv; });
it("enables anonymous access before the quota count is available, then updates the display", async () => {
  let resolveQuota!: (value: Response) => void;
  const quota = new Promise<Response>(resolve => { resolveQuota = resolve; });
  window.pvuv = vi.fn<(...args: unknown[]) => void>();
  vi.stubGlobal("fetch", vi.fn(async url => String(url).includes('eligibility=1')
    ? Response.json({ eligible: true, source: 'safari', remaining: null }) : quota));
  const { result } = renderHook(() => useChatgptOffer());
  await waitFor(() => expect(result.current).toEqual({ eligible: true, remaining: null }));
  expect(window.pvuv).toHaveBeenCalledWith('set', expect.objectContaining({ offer_source: 'safari' }));
  await act(async () => { resolveQuota(Response.json({ eligible: true, remaining: 2 })); });
  await waitFor(() => expect(result.current).toEqual({ eligible: true, remaining: 2 }));
});

it("requests the Profile-only Chrome allowance without emitting a legacy welcome exposure", async () => {
  window.pvuv = vi.fn<(...args: unknown[]) => void>();
  const fetch = vi.fn(async () => Response.json({ eligible: true, source: "chrome", remaining: 1 }));
  vi.stubGlobal("fetch", fetch);
  const { result } = renderHook(() => useChatgptOffer("profile"));
  await waitFor(() => expect(result.current).toEqual({ eligible: true, source: "chrome", remaining: 1 }));
  expect(fetch).toHaveBeenCalledExactlyOnceWith("/api/experiments/chatgpt?eligibility=1&tool=profile", expect.anything());
  expect(window.pvuv).not.toHaveBeenCalled();
});
