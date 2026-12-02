import { toHref } from "@/lib/wp/utils";

/**
 * XML-карты сайта Yoast → карты фронта. Yoast строит их на домене WP (/sitemap_index.xml,
 * /post-sitemap.xml…); мы отдаём те же файлы со своего домена и меняем адреса на адреса фронта.
 * Чистые функции — без fetch, их проверяют тесты.
 *
 * Yoast XML sitemaps → frontend sitemaps. Yoast builds them on the WP domain (/sitemap_index.xml,
 * /post-sitemap.xml…); we serve the same files from our own domain with URLs rewritten to the frontend.
 * Pure functions — no fetch, covered by tests.
 */

/**
 * Карты, для которых у фронта есть страницы (в том числе архивы авторов /blog/author/…).
 *
 * Sitemaps the frontend has pages for (including author archives /blog/author/…).
 */
const SUPPORTED = /^(sitemap_index|(post|page|product|category|post_tag|product_cat|product_tag|author)-sitemap\d*)\.xml$/;

export function isSupportedSitemap(file: string): boolean {
  return SUPPORTED.test(file);
}

/**
 * Архивы товарных таксономий на фронте — фильтры каталога: /shop?product_cat=slug.
 *
 * Product taxonomy archives on the frontend are catalog filters: /shop?product_cat=slug.
 */
const SHOP_TAXONOMY: Record<string, string> = {
  "product-category": "product_cat",
  "product-tag": "product_tag",
};

/**
 * Адрес из карты WP → адрес на фронте (или как есть, если это не страница WP).
 *
 * A URL from the WP sitemap → a frontend URL (or unchanged if it's not a WP page).
 */
export function mapSitemapUrl(url: string, wpUrl: string, siteUrl: string): string {
  const { href, external } = toHref(url, wpUrl);
  if (external || href.startsWith("/wp-content/")) return url; // картинки остаются на WP / images stay on WP

  const segments = href.split(/[?#]/)[0].split("/").filter(Boolean);
  const file = segments.at(-1) ?? "";
  if (segments.length === 1 && file.endsWith(".xml")) return `${siteUrl}/${file}`; // вложенная карта / nested sitemap

  const shopParam = SHOP_TAXONOMY[segments[0]];
  if (shopParam && segments.length > 1) return `${siteUrl}/shop?${shopParam}=${encodeURIComponent(file)}`;

  return siteUrl + href;
}

/**
 * Экранирование для текста XML (& в query-строке).
 *
 * Escaping for XML text (& in a query string).
 */
const escapeXml = (s: string) => s.replace(/&(?!amp;|lt;|gt;|quot;|apos;)/g, "&amp;");

export function rewriteSitemap(xml: string, wpUrl: string, siteUrl: string): string {
  return (
    xml
      // Оформление Yoast (XSL) лежит на домене WP — браузер не применит его к чужому домену.
      // Yoast styling (XSL) lives on the WP domain — the browser won't apply it to a different domain.
      .replace(/<\?xml-stylesheet[^?]*\?>\s*/g, "")
      // В индексе убираем карты, которых у фронта нет (например, авторов).
      // Remove sitemaps the frontend doesn't have (e.g. authors) from the index.
      .replace(/<sitemap>\s*<loc>([^<]+)<\/loc>[\s\S]*?<\/sitemap>\s*/g, (block, loc: string) => {
        const file = loc.trim().split("/").filter(Boolean).at(-1) ?? "";
        return isSupportedSitemap(file) ? block : "";
      })
      .replace(/<(loc|image:loc)>([^<]+)<\/\1>/g, (_, tag: string, loc: string) => {
        const decoded = loc.trim().replace(/&amp;/g, "&");
        return `<${tag}>${escapeXml(mapSitemapUrl(decoded, wpUrl, siteUrl))}</${tag}>`;
      })
  );
}
