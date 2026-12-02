import type { MenuLocation } from "@/lib/wp/types";

/**
 * Какое меню WP где показывать на фронте.
 *
 * Локации регистрирует плагин dk-headless (Настройки → Headless → «Register menu locations»),
 * поэтому они не зависят от темы WP. В админке («Внешний вид → Меню → Управление областями»)
 * они подписаны «Next.js: …» — туда и назначайте меню для фронта:
 *   "header_menu"        — Next.js: Header
 *   "header_menu_mobile" — Next.js: Header (mobile)
 *   "footer_menu"        — Next.js: Footer
 * Локации активной темы (у Twenty Twenty: primary, footer…) фронт не использует.
 *
 * `satisfies` проверяет, что значения — настоящие локации (опечатку TS не пропустит).
 *
 * Which WP menu to show where on the frontend.
 *
 * Locations are registered by the dk-headless plugin (Settings → Headless → "Register menu locations"),
 * so they don't depend on the WP theme. In the admin ("Appearance → Menus → Manage Locations")
 * they're labeled "Next.js: …" — assign the frontend menus there:
 *   "header_menu"        — Next.js: Header
 *   "header_menu_mobile" — Next.js: Header (mobile)
 *   "footer_menu"        — Next.js: Footer
 * The active theme's locations (Twenty Twenty: primary, footer…) are not used by the frontend.
 *
 * `satisfies` checks that the values are real locations (TS won't let a typo through).
 */
export const MENUS = {
  /** Навигация в шапке на десктопе. / Desktop header navigation. */
  header: "header_menu",
  /** Меню в выезжающей панели на телефоне. Пустое или null — то же, что header. / Menu in the mobile slide-out panel. Empty or null — same as header. */
  mobile: "header_menu_mobile",
  /** Ссылки в футере. null — не показывать. / Footer links. null — don't show. */
  footer: "footer_menu",
} satisfies Record<"header" | "mobile" | "footer", MenuLocation | null>;
