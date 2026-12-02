import { describe, expect, it } from "vitest";

import {
  autoExcerpt,
  buildMenuTree,
  cardTeaser,
  decodeEntities,
  lastSegment,
  localizeLinks,
  samePath,
  stripThemeOnlyBlocks,
  rewriteWpUrls,
  splitContent,
  toExcerpt,
  toHref,
  toPostFormat,
  toTitles,
} from "@/lib/wp/utils";

const WP = "https://wp.example.com";

describe("decodeEntities", () => {
  it("decodes numeric and named entities after wptexturize", () => {
    expect(decodeEntities("It&#8217;s &#x2014; &amp; more")).toBe("It’s — & more");
  });
  it("leaves an unknown entity as is", () => {
    expect(decodeEntities("&unknown;")).toBe("&unknown;");
  });
});

describe("toHref", () => {
  it("strips the WP domain and the /index.php prefix", () => {
    expect(toHref(`${WP}/index.php/about/team/`, WP)).toEqual({ href: "/about/team", external: false });
  });
  it("home → /", () => {
    expect(toHref(`${WP}/`, WP).href).toBe("/");
  });
  it("keeps query and hash", () => {
    expect(toHref(`${WP}/blog/post/?replytocom=5#respond`, WP).href).toBe("/blog/post?replytocom=5#respond");
  });
  it("foreign domain — external link", () => {
    expect(toHref("https://twitter.com/x", WP)).toEqual({ href: "https://twitter.com/x", external: true });
  });
  it("empty and # → #", () => {
    expect(toHref(null, WP).href).toBe("#");
    expect(toHref("#top", WP).href).toBe("#top");
  });
});

describe("rewriteWpUrls", () => {
  it("replaces the WP domain with the frontend domain, except /wp-content/", () => {
    const json = `{"url":"${WP}/about/","image":"${WP}/wp-content/uploads/a.jpg"}`;
    expect(rewriteWpUrls(json, WP, "https://site.com")).toBe(
      `{"url":"https://site.com/about/","image":"${WP}/wp-content/uploads/a.jpg"}`,
    );
  });
});

describe("buildMenuTree", () => {
  it("builds a tree from a flat list and sorts by order", () => {
    const tree = buildMenuTree(
      [
        { id: 2, parentId: 1, order: 2, label: "Child", url: `${WP}/about/team/`, target: "" },
        { id: 1, parentId: 0, order: 1, label: "About", url: `${WP}/about/`, target: "" },
        { id: 3, parentId: 0, order: 3, label: "X", url: "https://x.com", target: "_blank" },
      ],
      WP,
    );
    expect(tree.map((i) => i.label)).toEqual(["About", "X"]);
    expect(tree[0].children[0]).toMatchObject({ label: "Child", href: "/about/team" });
  });
});

describe("toExcerpt / splitContent", () => {
  it("the teaser before <!--more--> wins over the excerpt", () => {
    const r = toExcerpt("<p>auto [&hellip;]</p>", "<p>Intro</p>\n<!--more-->\n<p>Rest</p>");
    expect(r).toEqual({ excerpt: "<p>Intro</p>", excerptKind: "more" });
  });
  it("auto excerpt: \"[…]\" → \"…\"", () => {
    expect(toExcerpt("<p>Long text [&hellip;]</p>", "<p>Long text and more</p>")).toEqual({
      excerpt: "<p>Long text…</p>",
      excerptKind: "auto",
    });
  });
  it("a manual excerpt does not match the start of the content", () => {
    expect(toExcerpt("<p>Hand-written</p>", "<p>Body</p>").excerptKind).toBe("manual");
  });
  it("<!--more--> → anchor, <!--nextpage--> → pages", () => {
    const pages = splitContent("<p>A</p><!--more--><p>B</p><!--nextpage--><p>C</p>", 7);
    expect(pages).toEqual(['<p>A</p><span id="more-7"></span><p>B</p>', "<p>C</p>"]);
  });
});

describe("misc", () => {
  it("toPostFormat", () => {
    expect(toPostFormat("post-format-video")).toBe("video");
    expect(toPostFormat("weird")).toBe("standard");
    expect(toPostFormat(null)).toBe("standard");
  });
  it("toTitles: HTML in the title", () => {
    expect(toTitles("H<sub>2</sub>O &amp; co")).toEqual({ title: "H2O & co", titleHtml: "H<sub>2</sub>O &amp; co" });
  });
  it("lastSegment", () => {
    expect(lastSegment("about/team/")).toBe("team");
  });
});

describe("cardTeaser", () => {
  it("text teaser — HTML as is", () => {
    const html = '<p>Hello <a href="/x">link</a></p>';
    expect(cardTeaser(html)).toEqual({ html, plain: false });
  });
  it("Gutenberg blocks → plain text without glued words", () => {
    const html =
      '<p>Intro</p><div class="wp-block-buttons"><div class="wp-block-button"><a class="wp-block-button__link">Button</a></div></div><div class="wp-block-columns"><div class="wp-block-column"><p>Col &amp; one</p></div></div>';
    expect(cardTeaser(html)).toEqual({ html: "<p>Intro Button Col &amp; one</p>", plain: true });
  });
});

describe("localizeLinks", () => {
  it("internal links → frontend paths; files, admin and external links stay", () => {
    const html = `<a href="${WP}/blog/x/">x</a> <a href='${WP}/index.php/about/?a=1&amp;b=2'>a</a> <a href="${WP}/wp-content/uploads/f.pdf">f</a> <a href="${WP}/wp-admin/">admin</a> <a href="https://x.com/">ext</a> <img src="${WP}/blog/y/">`;
    expect(localizeLinks(html, WP)).toBe(
      `<a href="/blog/x">x</a> <a href='/about?a=1&amp;b=2'>a</a> <a href="${WP}/wp-content/uploads/f.pdf">f</a> <a href="${WP}/wp-admin/">admin</a> <a href="https://x.com/">ext</a> <img src="${WP}/blog/y/">`,
    );
  });
});

describe("stripThemeOnlyBlocks", () => {
  it("cuts the comment form with nested divs, keeps the rest", () => {
    const html =
      '<p>a</p><div class="wp-block-post-comments-form"><div><div>Logged in as api</div></div><a href="/logout">x</a></div><p>b</p><div class="wp-block-loginout"><a>Log out</a></div><nav class="wp-block-query-pagination is-layout-flex"><a href="/x?query-2-page=2">2</a></nav>';
    expect(stripThemeOnlyBlocks(html)).toBe("<p>a</p><p>b</p>");
  });
  it("leaves other blocks alone", () => {
    expect(stripThemeOnlyBlocks('<div class="wp-block-group"><p>x</p></div>')).toBe('<div class="wp-block-group"><p>x</p></div>');
  });
});

describe("localizeLinks: forms", () => {
  it("search form action → frontend", () => {
    expect(localizeLinks(`<form role="search" action="${WP}/">`, WP)).toBe('<form role="search" action="/">');
  });
});

describe("samePath", () => {
  it("decoded and percent-encoded non-Latin paths are equal", () => {
    expect(samePath("/greek/%ce%b5%cf%80%ce%af%cf%80%ce%b5%ce%b4%ce%bf-2", "/greek/επίπεδο-2")).toBe(true);
    expect(samePath("/about/", "/about")).toBe(true);
    expect(samePath("/about", "/about/team")).toBe(false);
  });
});

describe("autoExcerpt", () => {
  it("first N words + [&hellip;], like wp_trim_excerpt()", () => {
    expect(autoExcerpt("<p>One <b>two</b> three four</p>", 3)).toBe("<p>One two three [&hellip;]</p>");
    expect(autoExcerpt("<p>Short &amp; sweet</p>")).toBe("<p>Short &amp; sweet</p>");
    expect(autoExcerpt("")).toBe("");
  });
});

describe("non-Latin slugs", async () => {
  const { lastSegment, pickTermByPath } = await import("@/lib/wp/utils");
  it("lastSegment decodes %-encoded slugs (WPGraphQL looks up the plain slug)", () => {
    expect(lastSegment("greek/%ce%b5%cf%80%ce%af%cf%80%ce%b5%ce%b4%ce%bf-2")).toBe("επίπεδο-2");
    expect(lastSegment("about/team")).toBe("team");
    expect(lastSegment("bad/%E0%A4%A")).toBe("%E0%A4%A");
  });
  it("pickTermByPath matches encoded and plain forms", () => {
    const items = [{ link: "https://wp.test/greek/επίπεδο-2/" }];
    expect(pickTermByPath(items, "greek/%ce%b5%cf%80%ce%af%cf%80%ce%b5%ce%b4%ce%bf-2", "https://wp.test")).toBe(items[0]);
  });
});
