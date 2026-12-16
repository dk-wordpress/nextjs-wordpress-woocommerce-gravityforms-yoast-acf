import { getCache, waitUntil } from "@vercel/functions";

/**
 * Общий (между инстансами) кэш для Proxy — второй уровень под TtlCache.
 *
 * Зачем. На Vercel Proxy выполняется ДО кэша CDN: даже страница, которая лежит в CDN (x-vercel-cache: HIT),
 * сначала ждёт Proxy. У TtlCache память одного инстанса: новый (холодный) инстанс или тот, что простоял
 * дольше staleMs, идёт в WordPress — до 1 с за правилами/постоянными ссылками и до 2 с за проверкой адреса.
 * Отсюда «прогретая страница через какое-то время опять грузится»: замер — /contacts HIT за 1,1 с при
 * X-Route-Cache: MISS и за 0,1 с при HIT.
 *
 * Здесь — Vercel Runtime Cache (тот же регион, единицы миллисекунд, общий для всех функций и Proxy).
 * Локально и вне Vercel getCache() сам падает обратно в память процесса — поведение как раньше.
 * Аналогия с WP: TtlCache — static-переменная в PHP-процессе, shared-cache — объектный кэш (Redis),
 * общий для всех PHP-процессов.
 *
 * Свежесть — по вебхуку: /api/revalidate вызывает expireSharedRoutes() на любую правку в WP.
 *
 * A cross-instance cache for the Proxy — a second level under TtlCache.
 *
 * Why. On Vercel the Proxy runs BEFORE the CDN cache: even a page that sits in the CDN (x-vercel-cache: HIT)
 * waits for the Proxy first. TtlCache is one instance's memory: a new (cold) instance, or one idle longer
 * than staleMs, goes to WordPress — up to 1 s for rules/permalinks and up to 2 s for the path check.
 * Hence "a warmed page loads again after a while": measured — /contacts HIT took 1.1 s with
 * X-Route-Cache: MISS and 0.1 s with HIT.
 *
 * This is the Vercel Runtime Cache (same region, single-digit ms, shared by all functions and the Proxy).
 * Locally and outside Vercel getCache() falls back to process memory by itself — same behavior as before.
 * WP analogy: TtlCache is a static variable in a PHP process, the shared cache is the object cache (Redis)
 * shared by all PHP processes.
 *
 * Freshness comes from the webhook: /api/revalidate calls expireSharedRoutes() on any WP edit.
 */

/** Тег всех записей Proxy в общем кэше. / The tag of all Proxy entries in the shared cache. */
export const ROUTES_TAG = "proxy-routes";

/** Сколько ждать общий кэш, прежде чем идти в WP. / How long to wait for the shared cache before going to WP. */
const READ_DEADLINE_MS = 300;

const DAY = 24 * 3600;

const cache = () => getCache({ namespace: "headless-proxy" });

// Только на Vercel. Вне его getCache() — память процесса, и запись жила бы сутки: без настроенного
// вебхука (локальная разработка) Proxy сутки не видел бы правок в WP. Там хватает одного TtlCache.
// Vercel only. Elsewhere getCache() is process memory and an entry would live a day: without a configured
// webhook (local development) the Proxy wouldn't see WP edits for a day. TtlCache alone is enough there.
const enabled = () => Boolean(process.env.VERCEL);

// Значение оборачиваем: null («не найдено») — тоже ответ, а get() возвращает null при промахе.
// We wrap the value: null ("not found") is an answer too, while get() returns null on a miss.
type Stored<V> = { v: V };

async function readShared<V>(key: string): Promise<Stored<V> | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), READ_DEADLINE_MS);
  });
  try {
    const hit = await Promise.race([cache().get(key), deadline]);
    return hit && typeof hit === "object" && "v" in hit ? (hit as Stored<V>) : null;
  } catch {
    return null; // общий кэш недоступен — просто идём в WP / shared cache unavailable — just go to WP
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Обёртка над загрузчиком для TtlCache: сначала общий кэш, при промахе — WP и запись в общий кэш.
 * ttlFor — срок жизни в общем кэше, в секундах (для «не найдено» — короче: новая запись появится быстрее).
 *
 * A loader wrapper for TtlCache: the shared cache first, on a miss — WP and a write to the shared cache.
 * ttlFor is the lifetime in the shared cache, in seconds (shorter for "not found", so new content shows up sooner).
 */
export function sharedLoader<V>(
  key: string,
  load: () => Promise<V>,
  ttlFor: (value: V) => number = () => DAY,
): () => Promise<V> {
  if (!enabled()) return load;
  return async () => {
    const hit = await readShared<V>(key);
    if (hit) return hit.v;
    const value = await load();
    // Запись не ждём, но и не теряем: waitUntil держит функцию живой, пока set() не завершится.
    // We don't wait for the write, but don't lose it either: waitUntil keeps the function alive until set() completes.
    waitUntil(
      cache()
        .set(key, { v: value } satisfies Stored<V>, { ttl: ttlFor(value), tags: [ROUTES_TAG] })
        .catch(() => {}),
    );
    return value;
  };
}

/** «Найдено» — сутки, «не найдено» — минута. / "Found" — a day, "not found" — a minute. */
export const existsTtl = (found: unknown) => (found ? DAY : 60);

/** Сбросить все записи Proxy во всех инстансах (вебхук из WP). / Drop all Proxy entries across instances (WP webhook). */
export async function expireSharedRoutes(): Promise<void> {
  if (!enabled()) return;
  try {
    await cache().expireTag(ROUTES_TAG);
  } catch (err) {
    console.warn("[revalidate] shared route cache not expired:", (err as Error).message);
  }
}
