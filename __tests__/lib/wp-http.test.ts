import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * wpFetch: таймаут превращается в WpRequestError, 5 сбоев подряд размыкают автомат (дальше — мгновенная ошибка
 * без сетевого запроса), 4xx автомат не трогает.
 * wpFetch: a timeout becomes a WpRequestError, 5 failures in a row open the breaker (then an instant error
 * without a network call), 4xx doesn't affect the breaker.
 */
vi.mock("server-only", () => ({}));
const { wpFetch, resetBreaker, breakerState } = await import("@/lib/wp/http");
const { WpRequestError } = await import("@/lib/wp/errors");

const realFetch = globalThis.fetch;
beforeEach(() => resetBreaker());
afterEach(() => {
  globalThis.fetch = realFetch;
});

describe("wpFetch", () => {
  it("adds X-Request-Id and passes the response through", async () => {
    let seen: string | null = null;
    globalThis.fetch = vi.fn(async (_u: RequestInfo | URL, init?: RequestInit) => {
      seen = new Headers(init?.headers).get("X-Request-Id");
      return new Response("{}", { status: 200 });
    }) as typeof fetch;
    const res = await wpFetch("http://wp.test/wp-json/x");
    expect(res.status).toBe(200);
    expect(seen).toMatch(/^[0-9a-z]+-[0-9a-z]+$/);
  });

  it("turns a timeout into WpRequestError", async () => {
    globalThis.fetch = vi.fn(
      (_u: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_, reject) => init?.signal?.addEventListener("abort", () => reject(init.signal!.reason))),
    ) as typeof fetch;
    await expect(wpFetch("http://wp.test/slow", { timeoutMs: 20 })).rejects.toBeInstanceOf(WpRequestError);
  });

  it("opens the circuit after 5 failures and then fails fast without calling WP", async () => {
    const spy = vi.fn(async () => new Response("", { status: 502 }));
    globalThis.fetch = spy as typeof fetch;
    for (let i = 0; i < 5; i++) await wpFetch("http://wp.test/x");
    expect(breakerState().open).toBe(true);
    await expect(wpFetch("http://wp.test/x")).rejects.toThrow(/circuit open/);
    expect(spy).toHaveBeenCalledTimes(5);
  });

  it("4xx is a real answer, not a failure", async () => {
    globalThis.fetch = vi.fn(async () => new Response("", { status: 404 })) as typeof fetch;
    for (let i = 0; i < 6; i++) await wpFetch("http://wp.test/missing");
    expect(breakerState()).toEqual({ open: false, failures: 0 });
  });
});
