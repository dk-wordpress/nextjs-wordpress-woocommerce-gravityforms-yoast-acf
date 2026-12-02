import { describe, expect, it } from "vitest";

import { matchRedirect, type RedirectRule } from "@/lib/routing/redirects";

const rule = (r: Partial<RedirectRule>): RedirectRule => ({
  source: "/old",
  regex: false,
  code: 301,
  target: "/new",
  case: false,
  trailing: true,
  ...r,
});

describe("matchRedirect (Redirection rules)", () => {
  it("plain: case, trailing slash and query are ignored by default", () => {
    const rules = [rule({})];
    expect(matchRedirect("/old", rules)).toEqual({ code: 301, target: "/new" });
    expect(matchRedirect("/OLD/", rules)).toEqual({ code: 301, target: "/new" });
    expect(matchRedirect("/old?utm=x", rules)).toEqual({ code: 301, target: "/new" });
    expect(matchRedirect("/older", rules)).toBeNull();
  });

  it("plain: case-sensitive and strict trailing slash when set", () => {
    const rules = [rule({ case: true, trailing: false })];
    expect(matchRedirect("/OLD", rules)).toBeNull();
    expect(matchRedirect("/old/", rules)).toBeNull();
  });

  it("regex with $1 substitution", () => {
    const rules = [rule({ source: "^/legacy/(.*)$", regex: true, target: "/blog/$1" })];
    expect(matchRedirect("/legacy/hello-world", rules)).toEqual({ code: 301, target: "/blog/hello-world" });
  });

  it("410 / 404 error rules and rule order", () => {
    const rules = [rule({ source: "/gone", code: 410, target: null }), rule({ source: "/gone", target: "/x" })];
    expect(matchRedirect("/gone", rules)).toEqual({ code: 410, target: null });
  });

  it("broken regex is skipped, not thrown", () => {
    expect(matchRedirect("/a", [rule({ source: "(?<", regex: true })])).toBeNull();
  });
});
