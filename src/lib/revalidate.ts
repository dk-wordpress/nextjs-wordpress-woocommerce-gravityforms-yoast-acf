import { createHash, timingSafeEqual } from "node:crypto";

import { isValidTag } from "@/lib/cache-tags";

/**
 * Чистая логика вебхука /api/revalidate — отдельно от Route Handler, чтобы её можно было тестировать.
 *
 * Pure logic of the /api/revalidate webhook — kept apart from the Route Handler so it can be tested.
 */

/**
 * Сравнение секрета за постоянное время (как hash_equals() в PHP): обычное === выходит
 * на первом несовпавшем символе, и по времени ответа секрет можно подбирать посимвольно.
 * Хэшируем оба значения — timingSafeEqual требует буферы одинаковой длины.
 *
 * Constant-time secret comparison (like hash_equals() in PHP): a plain === returns
 * at the first mismatching character, so the secret could be guessed char by char via response timing.
 * We hash both values — timingSafeEqual requires buffers of equal length.
 */
export function secretMatches(given: string | null, expected: string | undefined): boolean {
  if (!given || !expected) return false;
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

// Discriminated union: по полю ok TypeScript понимает, есть ли tags или error.
// Discriminated union: the `ok` field tells TypeScript whether `tags` or `error` is present.
export type ParsedTags = { ok: true; tags: string[] } | { ok: false; error: string };

/**
 * Тело { tags: string[] } → уникальные допустимые теги. Пустой список — проверка связи.
 *
 * Body { tags: string[] } → unique valid tags. An empty list is a connectivity check.
 */
export function parseTags(body: unknown): ParsedTags {
  const raw = (body as { tags?: unknown } | null)?.tags;
  if (!Array.isArray(raw)) return { ok: false, error: "Expected { tags: string[] }" };
  if (raw.length > 100) return { ok: false, error: "Too many tags" };
  const invalid = raw.filter((t) => !isValidTag(t));
  if (invalid.length) return { ok: false, error: `Unknown tags: ${invalid.slice(0, 5).join(", ")}` };
  return { ok: true, tags: [...new Set(raw as string[])] };
}

/**
 * Как сбросить тег. revalidateTag(tag, "max") — stale-while-revalidate: ближайший посетитель мгновенно
 * получает прежнюю копию из CDN, а свежая собирается в фоне. { expire: 0 } — копия выброшена, и посетитель
 * ждёт полную сборку страницы с походами в WP (секунды).
 *
 * Широкие теги (wp, woo, wp-content…) задевают почти все страницы, а плагин шлёт их и на служебные события
 * (вложение отредактировано, сменился статус наличия, опция Yoast). С { expire: 0 } после каждого такого события
 * весь сайт снова становился «холодным» — первый заход на каждую страницу опять долгий. Поэтому для них — "max".
 * Мгновенно (expire: 0) — только точечные теги, где важна точность: остаток товара и схема формы
 * (иначе форма уйдёт со старыми полями).
 *
 * How to purge a tag. revalidateTag(tag, "max") is stale-while-revalidate: the next visitor instantly
 * gets the previous copy from the CDN while a fresh one builds in the background. { expire: 0 } throws the copy
 * away, and the visitor waits for a full page build with WP requests (seconds).
 *
 * Broad tags (wp, woo, wp-content…) touch almost every page, and the plugin also sends them on housekeeping events
 * (an attachment edited, a stock status flipped, a Yoast option). With { expire: 0 } every such event made
 * the whole site "cold" again — the first visit to each page was slow again. Hence "max" for them.
 * Immediate (expire: 0) only for narrow tags where accuracy matters: product stock and a form schema
 * (otherwise the form would submit with old fields).
 */
export function purgeProfile(tag: string): "max" | { expire: 0 } {
  return tag.startsWith("product-") || tag.startsWith("gf-") ? { expire: 0 } : "max";
}
