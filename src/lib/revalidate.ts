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
