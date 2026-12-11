import type { MetadataRoute } from "next";
import { cacheLife, cacheTag } from "next/cache";

import { TAG } from "@/lib/cache-tags";
import { getReadingSettings } from "@/lib/wp";
import { SITE_URL } from "@/lib/wp/config";

/**
 * /robots.txt фронта (у WP-хоста свой — «Disallow: /», его отдаёт плагин Headless).
 * Галочка «Попросить поисковые системы не индексировать сайт» (Настройки → Чтение) закрывает всё —
 * как do_robots() в WP. Иначе — служебные страницы WooCommerce закрыты, карта — Yoast.
 *
 * The frontend's /robots.txt (the WP host has its own — "Disallow: /", served by the Headless plugin).
 * The "Discourage search engines from indexing this site" checkbox (Settings → Reading) blocks everything —
 * like do_robots() in WP. Otherwise WooCommerce service pages are blocked and the sitemap is Yoast's.
 */
// Файловая конвенция: app/robots.ts → Next сам отдаёт /robots.txt из возвращённого объекта.
// File convention: app/robots.ts → Next serves /robots.txt from the returned object.
// Как в llms.txt: 'use cache' + свой cacheTag. Без этого robots.txt пререндерился при сборке
// и вебхук его не сбрасывал — после снятия галочки «не индексировать» на Vercel до следующего
// деплоя оставался «Disallow: /» (страницы уже отдавали index, follow).
// Like llms.txt: 'use cache' + its own cacheTag. Without it robots.txt was prerendered at build time
// and the webhook didn't purge it — after unticking "Discourage search engines" Vercel kept serving
// "Disallow: /" until the next deploy (while pages already said index, follow).
async function loadRobots(): Promise<MetadataRoute.Robots> {
  "use cache";
  cacheTag(TAG.wp, TAG.settings);

  const result = await getReadingSettings();
  // WP не ответил — запасные настройки, но ненадолго. / WP didn't respond — fallback settings, briefly.
  if (result.ok) cacheLife("hours");
  else cacheLife("minutes");
  const reading = result.data;

  if (!reading.blogPublic) {
    return { rules: { userAgent: "*", disallow: "/" } };
  }

  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/cart", "/checkout", "/my-account", "/search", "/api/"],
    },
    sitemap: `${SITE_URL}/sitemap_index.xml`,
  };
}

export default function robots(): Promise<MetadataRoute.Robots> {
  return loadRobots();
}
