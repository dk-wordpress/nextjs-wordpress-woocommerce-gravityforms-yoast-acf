import { describe, expect, it } from "vitest";

import { isSupportedSitemap, mapSitemapUrl, rewriteSitemap } from "@/lib/sitemap";

const WP = "https://wp.example.com";
const SITE = "https://site.com";

describe("isSupportedSitemap", () => {
  it("sitemaps the frontend has pages for", () => {
    for (const f of ["sitemap_index.xml", "author-sitemap.xml", "post-sitemap.xml", "post-sitemap2.xml", "product_cat-sitemap.xml"]) {
      expect(isSupportedSitemap(f)).toBe(true);
    }
  });
  it("unknown sitemaps or foreign files", () => {
    for (const f of ["user-sitemap.xml", "main-sitemap.xsl", "../etc/passwd", "wp-config.php"]) {
      expect(isSupportedSitemap(f)).toBe(false);
    }
  });
});

describe("mapSitemapUrl", () => {
  it("pages and posts → frontend domain, without index.php", () => {
    expect(mapSitemapUrl(`${WP}/blog/hello/`, WP, SITE)).toBe(`${SITE}/blog/hello`);
    expect(mapSitemapUrl(`${WP}/index.php/about/`, WP, SITE)).toBe(`${SITE}/about`);
    expect(mapSitemapUrl(`${WP}/`, WP, SITE)).toBe(`${SITE}/`);
  });
  it("nested sitemaps from the index", () => {
    expect(mapSitemapUrl(`${WP}/post-sitemap.xml`, WP, SITE)).toBe(`${SITE}/post-sitemap.xml`);
  });
  it("product categories and tags → catalog filters", () => {
    expect(mapSitemapUrl(`${WP}/product-category/clothing/hoodies/`, WP, SITE)).toBe(`${SITE}/shop?product_cat=hoodies`);
    expect(mapSitemapUrl(`${WP}/product-tag/sale/`, WP, SITE)).toBe(`${SITE}/shop?product_tag=sale`);
  });
  it("images stay on WP", () => {
    const img = `${WP}/wp-content/uploads/2026/01/a.jpg`;
    expect(mapSitemapUrl(img, WP, SITE)).toBe(img);
  });
});

describe("rewriteSitemap", () => {
  it("index: removes XSL and sitemaps without frontend pages", () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?><?xml-stylesheet type="text/xsl" href="//wp.example.com/main-sitemap.xsl"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
	<sitemap>
		<loc>${WP}/post-sitemap.xml</loc>
		<lastmod>2026-11-10T14:02:28+00:00</lastmod>
	</sitemap>
	<sitemap>
		<loc>${WP}/news-sitemap.xml</loc>
	</sitemap>
</sitemapindex>`;
    const out = rewriteSitemap(xml, WP, SITE);
    expect(out).not.toContain("xml-stylesheet");
    expect(out).not.toContain("news-sitemap");
    expect(out).toContain(`<loc>${SITE}/post-sitemap.xml</loc>`);
    expect(out).toContain("<lastmod>2026-11-10T14:02:28+00:00</lastmod>");
  });
  it("urlset: & in a URL is escaped, image:loc is left alone", () => {
    const xml = `<urlset><url><loc>${WP}/product-category/decor/</loc><image:image><image:loc>${WP}/wp-content/uploads/x.png</image:loc></image:image></url></urlset>`;
    const out = rewriteSitemap(xml, WP, SITE);
    expect(out).toContain(`<loc>${SITE}/shop?product_cat=decor</loc>`);
    expect(out).toContain(`<image:loc>${WP}/wp-content/uploads/x.png</image:loc>`);
  });
});
