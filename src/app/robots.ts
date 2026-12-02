import type { MetadataRoute } from "next";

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
export default async function robots(): Promise<MetadataRoute.Robots> {
  const { data: reading } = await getReadingSettings();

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
