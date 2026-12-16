import { afterEach, describe, expect, it, vi } from "vitest";

import { existsTtl, expireSharedRoutes, sharedLoader } from "@/lib/cache/shared-cache";

// Вне Vercel getCache() из @vercel/functions — память процесса, так что логику можно проверить без сети.
// Outside Vercel getCache() from @vercel/functions is process memory, so the logic is testable offline.
describe("sharedLoader", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("off Vercel — the loader as is (no day-long cache without a webhook)", async () => {
    const load = vi.fn(async () => 1);
    expect(sharedLoader("t:off", load)).toBe(load);
  });

  it("on Vercel — a second cold instance gets the value without WP, the webhook drops it", async () => {
    vi.stubEnv("VERCEL", "1");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const load = vi.fn(async () => ({ id: 7 }));
    expect(await sharedLoader("t:on", load)()).toEqual({ id: 7 });
    await new Promise((r) => setTimeout(r, 0)); // set() идёт в фоне / set() runs in the background
    expect(await sharedLoader("t:on", load)()).toEqual({ id: 7 });
    expect(load).toHaveBeenCalledTimes(1);

    await expireSharedRoutes();
    await sharedLoader("t:on", load)();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("null (not found) is cached too, but briefly", async () => {
    vi.stubEnv("VERCEL", "1");
    const load = vi.fn(async () => null);
    await sharedLoader("t:null", load, existsTtl)();
    await new Promise((r) => setTimeout(r, 0));
    expect(await sharedLoader("t:null", load, existsTtl)()).toBeNull();
    expect(load).toHaveBeenCalledTimes(1);
    expect(existsTtl(null)).toBe(60);
    expect(existsTtl(true)).toBe(86_400);
  });
});
