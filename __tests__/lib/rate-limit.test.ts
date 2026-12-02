import { beforeEach, describe, expect, it } from "vitest";

import { rateLimit, resetRateLimits } from "@/lib/security/rate-limit";

describe("rateLimit", () => {
  beforeEach(resetRateLimits);

  it("allows up to max, then blocks", () => {
    const r = [1, 2, 3, 4].map(() => rateLimit("k", 3, 1000, 0).ok);
    expect(r).toEqual([true, true, true, false]);
  });

  it("resets after the window", () => {
    for (let i = 0; i < 3; i++) rateLimit("k", 3, 1000, 0);
    expect(rateLimit("k", 3, 1000, 500).ok).toBe(false);
    expect(rateLimit("k", 3, 1000, 1000).ok).toBe(true);
  });

  it("keeps keys separate and reports retryAfter", () => {
    rateLimit("a", 1, 60_000, 0);
    const blocked = rateLimit("a", 1, 60_000, 30_000);
    expect(blocked).toEqual({ ok: false, retryAfter: 30 });
    expect(rateLimit("b", 1, 60_000, 30_000).ok).toBe(true);
  });
});
