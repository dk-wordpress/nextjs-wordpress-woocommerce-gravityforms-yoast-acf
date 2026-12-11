import { describe, expect, it } from "vitest";

import { pagedTitle, toMetadata } from "@/lib/seo";
import type { SeoMeta } from "@/lib/wp/types";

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

describe("toMetadata description", () => {
  const seo: SeoMeta = {
    title: null, description: null, canonicalPath: null, noindex: false, nofollow: false,
    ogTitle: null, ogDescription: null, ogType: "website", ogImage: null,
    twitterTitle: null, twitterDescription: null, twitterImage: null, twitterCard: null,
    twitterSite: null, siteName: null, locale: null, publishedTime: null, modifiedTime: null,
    author: null, schema: null,
  };

  it("uses the Yoast meta description, then og:description", () => {
    expect(toMetadata({ ...seo, description: "Meta" }, "T", true).description).toBe("Meta");
    expect(toMetadata({ ...seo, ogDescription: "Excerpt" }, "T", true).description).toBe("Excerpt");
  });
  // `description: undefined` в Next затирает описание из layout → ключа быть не должно.
  // In Next `description: undefined` wipes the layout's description → the key must be absent.
  it("leaves the key out when Yoast has nothing, so the layout's tagline is inherited", () => {
    expect("description" in toMetadata(seo, "T", true)).toBe(false);
    expect("description" in toMetadata({ ...seo, description: "" }, "T", true)).toBe(false);
  });
});
