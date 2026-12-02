import { describe, expect, it } from "vitest";

import { pagedTitle } from "@/lib/seo";

describe("pagedTitle (like Yoast paged titles)", () => {
  it("inserts the page number before the site name", () => {
    expect(pagedTitle({ absolute: "Markup Archives - Headless Demo" }, 2)).toEqual({
      absolute: "Markup Archives - Page 2 - Headless Demo",
    });
  });
  it("plain titles (the layout template adds the site) get a suffix", () => {
    expect(pagedTitle("Month: January 2012", 3)).toBe("Month: January 2012 - Page 3");
  });
  it("page 1 is unchanged", () => {
    expect(pagedTitle("Shop", 1)).toBe("Shop");
  });
});
