import { cacheLife, cacheTag } from "next/cache";

import { TAG } from "@/lib/cache-tags";
import { isSupportedSitemap, rewriteSitemap } from "@/lib/sitemap";
import { SITE_URL, WP_URL } from "@/lib/wp/config";
import { wpFetch } from "@/lib/wp/http";

/**
 * /sitemap_index.xml, /post-sitemap.xml … — карты сайта Yoast SEO с домена фронта.
 * Публичные адреса переписываются сюда в next.config.ts (rewrites), как add_rewrite_rule в WP.
 * Yoast сам решает, что попадает в карту (noindex, исключённые типы и т.д.) — мы только меняем адреса.
 *
 * /sitemap_index.xml, /post-sitemap.xml … — Yoast SEO sitemaps served from the frontend domain.
 * Public URLs are rewritten here in next.config.ts (rewrites), like add_rewrite_rule in WP.
 * Yoast decides what goes into the sitemap (noindex, excluded types, etc.) — we only change the URLs.
 */

/**
 * XML от Yoast. null — карты нет (404 у WP). Кэш: сбрасывается вебхуком при правке контента.
 *
 * XML from Yoast. null — no such sitemap (404 on WP). Cache: purged by the webhook when content changes.
 */
async function loadSitemap(file: string): Promise<string | null> {
  "use cache";
  cacheTag(TAG.wp, TAG.content, TAG.woo);
  cacheLife("hours");
  // Карты Yoast публичные — без Application Password, как их читает Google.
  // Yoast sitemaps are public — no Application Password, the way Google reads them.
  const res = await wpFetch(`${WP_URL}/${file}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Yoast sitemap ${file}: HTTP ${res.status}`);
  return rewriteSitemap(await res.text(), WP_URL, SITE_URL);
}

// ctx.params — Promise: в Next 15+ параметры маршрута асинхронные, их нужно await.
// ctx.params is a Promise: since Next 15 route params are async and must be awaited.
export async function GET(_request: Request, ctx: RouteContext<"/sitemaps/[file]">) {
  const { file } = await ctx.params;
  if (!isSupportedSitemap(file)) return new Response("Not found", { status: 404 });

  try {
    const xml = await loadSitemap(file);
    if (xml === null) return new Response("Not found", { status: 404 });
    return new Response(xml, {
      headers: { "Content-Type": "application/xml; charset=utf-8", "X-Robots-Tag": "noindex" },
    });
  } catch (err) {
    console.warn(err instanceof Error ? err.message : err);
    return new Response("Sitemap is temporarily unavailable", { status: 503 });
  }
}
