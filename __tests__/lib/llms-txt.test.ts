import { describe, expect, it } from "vitest";

import { buildLlmsTxt, menuToLinks } from "@/lib/llms-txt";
import type { MenuItem } from "@/lib/wp/types";

const SITE = "https://site.com";

// Те же проверки, что делает Lighthouse (core/audits/agentic/llms-txt.js).
// The same checks Lighthouse does (core/audits/agentic/llms-txt.js).
function lighthouseErrors(content: string): string[] {
  const errors: string[] = [];
  if (/^\s*<(!doctype\s+html|html)\b/i.test(content)) errors.push("html");
  if (!/^[^\S\r\n]*#[^\S\r\n]+.+/m.test(content)) errors.push("h1");
  if (!/\[[^[\]\r\n]+\]\([^)\r\n]+\)/.test(content)) errors.push("links");
  if (content.length < 50) errors.push("short");
  return errors;
}

const item = (id: number, label: string, href: string, children: MenuItem[] = []): MenuItem => ({
  id,
  label,
  href,
  external: href.startsWith("http"),
  children,
});

describe("menuToLinks", () => {
  it("flattens the tree, makes URLs absolute, drops '#' and duplicates", () => {
    const menu = [
      item(1, "Blog", "/blog", [item(2, "News", "/category/news")]),
      item(3, "More", "#"),
      item(4, "Blog again", "/blog"),
      item(5, "GitHub", "https://github.com/x"),
    ];
    expect(menuToLinks(menu, SITE)).toEqual([
      { title: "Blog", url: "https://site.com/blog" },
      { title: "News", url: "https://site.com/category/news" },
      { title: "GitHub", url: "https://github.com/x" },
    ]);
  });
});

describe("buildLlmsTxt", () => {
  it("passes the Lighthouse checks with full data", () => {
    const txt = buildLlmsTxt({
      siteUrl: `${SITE}/`,
      title: "My Site",
      description: "Just another\nWordPress site",
      sections: [{ title: "Shop", url: `${SITE}/shop` }],
      posts: [{ title: "Hello [world]", url: `${SITE}/hello world` }],
    });
    expect(lighthouseErrors(txt)).toEqual([]);
    expect(txt.startsWith("# My Site\n\n> Just another WordPress site\n")).toBe(true);
    expect(txt).toContain("- [Shop](https://site.com/shop)");
    expect(txt).toContain("- [Hello world](https://site.com/hello%20world)");
    expect(txt).toContain("## Optional");
  });

  it("still passes when WP returned nothing (fallback values)", () => {
    const txt = buildLlmsTxt({ siteUrl: SITE, title: "", description: "", sections: [], posts: [] });
    expect(lighthouseErrors(txt)).toEqual([]);
    expect(txt.startsWith("# site.com\n")).toBe(true);
    expect(txt).not.toContain("## Recent posts");
  });
});
