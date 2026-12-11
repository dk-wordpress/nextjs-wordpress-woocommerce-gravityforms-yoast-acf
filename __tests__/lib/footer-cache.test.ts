import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/wp", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {} }));

import { untilNewYear } from "@/components/site/site-footer";

describe("untilNewYear", () => {
  it("живёт до 1 января, а не сутки / lives until Jan 1, not a day", () => {
    const life = untilNewYear(new Date(Date.UTC(2026, 11, 11, 9, 0, 0)));
    expect(life.revalidate).toBe(21 * 24 * 3600 - 9 * 3600);
    expect(life.expire).toBe(life.revalidate);
  });

  it("не меньше часа под Новый год / at least an hour right before New Year", () => {
    const life = untilNewYear(new Date(Date.UTC(2026, 11, 31, 23, 59, 30)));
    expect(life.revalidate).toBe(3600);
  });
});
