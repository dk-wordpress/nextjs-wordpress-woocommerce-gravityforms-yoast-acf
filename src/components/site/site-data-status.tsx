import { MENUS } from "@/config/menus";
import { getMenu, getSiteSettings } from "@/lib/wp";

import { WpDataAlert } from "./wp-data-alert";

/**
 * Одна общая плашка под шапкой для «глобальных» данных: настройки сайта и меню.
 * Эти же функции вызывают SiteHeader и SiteFooter — повторного запроса к WP не будет,
 * результат берётся из кэша ('use cache' в @/lib/wp).
 * Сами хедер и футер про ошибки не знают — они просто рисуют fallback из .data.
 *
 * One shared banner below the header for "global" data: site settings and menus.
 * SiteHeader and SiteFooter call the same functions — there won't be a second request to WP,
 * the result comes from the cache ('use cache' in @/lib/wp).
 * The header and footer themselves know nothing about errors — they just render the fallback from .data.
 */
export async function SiteDataStatus() {
  // Только те локации, что выбраны в src/config/menus.ts (без повторов).
  // Only the locations chosen in src/config/menus.ts (without duplicates).
  const locations = [...new Set(Object.values(MENUS).filter((l) => l !== null))];
  const results = await Promise.all([getSiteSettings(), ...locations.map((l) => getMenu(l))]);

  if (results.every((r) => r.ok)) return null;

  return (
    <div className="container mx-auto px-4 pt-4">
      <WpDataAlert results={results} />
    </div>
  );
}
