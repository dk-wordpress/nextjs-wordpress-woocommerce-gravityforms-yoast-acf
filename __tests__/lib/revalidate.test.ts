import { describe, expect, it } from "vitest";

import { TAG, commentsTag, formTag, isValidTag, productTag } from "@/lib/cache-tags";
import { parseTags, purgeProfile, secretMatches } from "@/lib/revalidate";

describe("isValidTag", () => {
  it("accepts the tags the plugin sends", () => {
    for (const t of [...Object.values(TAG), commentsTag(12), formTag(1), productTag("hoodie-with-logo"), "product-%d1%88%d0%b0"]) {
      expect(isValidTag(t)).toBe(true);
    }
  });
  it("rejects everything else", () => {
    for (const t of ["", "posts", "comments-x", "product-", "wp content", 42, null]) {
      expect(isValidTag(t)).toBe(false);
    }
  });
});

describe("parseTags", () => {
  it("unique tags", () => {
    expect(parseTags({ tags: ["wp", "wp", "woo"] })).toEqual({ ok: true, tags: ["wp", "woo"] });
  });
  it("an empty list is a connectivity check", () => {
    expect(parseTags({ tags: [] })).toEqual({ ok: true, tags: [] });
  });
  it("format errors", () => {
    expect(parseTags(null).ok).toBe(false);
    expect(parseTags({ tags: "wp" }).ok).toBe(false);
    expect(parseTags({ tags: ["wp", "evil"] })).toEqual({ ok: false, error: "Unknown tags: evil" });
  });
});

describe("secretMatches", () => {
  it("only the exact secret matches", () => {
    expect(secretMatches("s3cret", "s3cret")).toBe(true);
    expect(secretMatches("s3cret!", "s3cret")).toBe(false);
    expect(secretMatches("x", "s3cret")).toBe(false);
  });
  it("secret missing on the frontend or in the request — rejected", () => {
    expect(secretMatches("", "s3cret")).toBe(false);
    expect(secretMatches(null, "s3cret")).toBe(false);
    expect(secretMatches("s3cret", undefined)).toBe(false);
    expect(secretMatches("", "")).toBe(false);
  });
});

describe("purgeProfile", () => {
  it("broad tags — stale-while-revalidate, visitors don't wait", () => {
    for (const t of [...Object.values(TAG), commentsTag(5)]) expect(purgeProfile(t)).toBe("max");
  });
  it("stock and form schema — immediately", () => {
    expect(purgeProfile(productTag("hoodie"))).toEqual({ expire: 0 });
    expect(purgeProfile(formTag(3))).toEqual({ expire: 0 });
  });
});
