import { describe, expect, it, vi } from "vitest";

// notFound() бросает — подменяем, чтобы проверить, что он вызван. / notFound() throws — stub it to assert it was called.
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

const { parsePaged, parsePostPage } = await import("@/lib/route-params");

describe("parsePaged (/{posts page}/page/N)", () => {
  it("splits base and number", () => {
    expect(parsePaged(["blog", "page", "3"])).toEqual({ base: "blog", n: 3 });
    expect(parsePaged(["a", "b", "page", "2"])).toEqual({ base: "a/b", n: 2 });
  });
  it("ignores non-paged paths", () => {
    expect(parsePaged(["page", "2"])).toBeNull();
    expect(parsePaged(["blog", "post"])).toBeNull();
  });
  it("404s on junk numbers", () => {
    expect(() => parsePaged(["blog", "page", "02"])).toThrow("NEXT_NOT_FOUND");
    expect(() => parsePaged(["blog", "page", "0"])).toThrow("NEXT_NOT_FOUND");
  });
});

describe("parsePostPage (<!--nextpage--> → /post/2)", () => {
  it("takes the trailing number", () => {
    expect(parsePostPage(["blog", "post", "2"])).toEqual({ base: "blog/post", n: 2 });
  });
  it("needs a base and an all-digit last segment", () => {
    expect(parsePostPage(["2"])).toBeNull();
    expect(parsePostPage(["blog", "post-2b"])).toBeNull();
  });
});

describe("pageNumbers (generateStaticParams for /page/N)", () => {
  it("2..totalPages, page 1 has its own route", async () => {
    const { pageNumbers } = await import("@/lib/route-params");
    expect(pageNumbers(0)).toEqual([]);
    expect(pageNumbers(1)).toEqual([]);
    expect(pageNumbers(4)).toEqual([{ n: "2" }, { n: "3" }, { n: "4" }]);
  });
  it("capped at MAX_LIST_PAGES", async () => {
    const { pageNumbers, MAX_LIST_PAGES } = await import("@/lib/route-params");
    expect(pageNumbers(10_000)).toHaveLength(MAX_LIST_PAGES - 1);
  });
});
