import type { MetadataRoute } from "next";

import { getSiteSettings } from "@/lib/wp";

/**
 * Web App Manifest (/manifest.webmanifest): имя и значок для «На экран Домой» на телефоне.
 * Название — из WP (Настройки → Общие), значок — «Значок сайта» WP.
 *
 * Web App Manifest (/manifest.webmanifest): name and icon for "Add to Home Screen" on phones.
 * The name comes from WP (Settings → General), the icon is the WP "Site Icon".
 */
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const { data: site } = await getSiteSettings();
  return {
    name: site.title,
    short_name: site.title,
    description: site.description || undefined,
    start_url: "/",
    display: "standalone",
    background_color: "#0a0a0a",
    theme_color: "#0a0a0a",
    icons: site.iconUrl ? [{ src: site.iconUrl, sizes: "512x512", type: "image/png" }] : [{ src: "/favicon.ico", sizes: "any" }],
  };
}
