import "server-only";

import { WP_URL } from "./config";
import type { FlexibleSection } from "./types";
import { localizeLinks, toHref } from "./utils";

/**
 * Секции ACF Flexible Content (от плагина) → общий вид для REST и GraphQL. Ссылки на сам WP внутри данных
 * (поля «ссылка», связанные записи, ссылки в WYSIWYG) переписываем на адреса фронта; файлы из uploads не трогаем.
 *
 * ACF Flexible Content sections (from the plugin) → one shape for REST and GraphQL. Links to WP itself inside
 * the data (link fields, related posts, links in WYSIWYG) are rewritten to frontend URLs; uploads stay as they are.
 */
function localize(value: unknown): unknown {
  if (typeof value === "string") {
    if (value.includes("<") && value.includes(WP_URL)) return localizeLinks(value, WP_URL);
    if (value.startsWith(WP_URL) && !value.includes("/wp-content/")) return toHref(value, WP_URL).href;
    return value;
  }
  if (Array.isArray(value)) return value.map(localize);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, localize(v)]));
  }
  return value;
}

export function toSections(raw: unknown): FlexibleSection[] {
  const list = typeof raw === "string" ? (JSON.parse(raw || "[]") as unknown) : raw;
  if (!Array.isArray(list)) return [];
  return list
    .filter((s): s is { field: string; layout: string; data: Record<string, unknown> } =>
      Boolean(s && typeof s === "object" && typeof (s as { layout?: unknown }).layout === "string"),
    )
    .map((s) => ({ field: s.field, layout: s.layout, data: localize(s.data ?? {}) as Record<string, unknown> }));
}
