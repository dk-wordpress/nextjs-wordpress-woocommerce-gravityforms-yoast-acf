/**
 * TtlCache — маленький in-memory кэш для мест, где 'use cache' недоступен (Proxy).
 * По смыслу — WP transients, только в памяти процесса Node.js.
 *
 * Что умеет (и как это называется — пригодится на собеседовании):
 *
 *  • TTL — запись «свежая» ttlMs миллисекунд.
 *  • Stale-while-revalidate (SWR) — ещё staleMs после TTL отдаём старое значение
 *    МГНОВЕННО, а свежее подтягиваем в фоне. Пользователь не ждёт WP.
 *  • Stale-if-error — если фоновое обновление упало, продолжаем отдавать старое.
 *  • Request coalescing (single-flight) — 50 одновременных запросов одного ключа
 *    = 1 запрос к WP; остальные ждут тот же Promise. Защита от «cache stampede».
 *  • Negative caching — «не найдено» тоже кэшируем, но короче (ttlFor),
 *    чтобы новая запись появилась быстро, а мусорные URL не долбили WP.
 *  • LRU-вытеснение — не больше maxEntries ключей; выкидываем самый давно читанный.
 *    Map в JS хранит порядок вставки: delete + set = «переместить в конец».
 *  • Статистика hit/miss/stale — видно, что кэш реально работает.
 *
 * Ограничение (честно): кэш живёт в памяти ОДНОГО процесса. На serverless/нескольких
 * инстансах у каждого свой кэш — для «существует ли URL» это нормально, для
 * общего состояния нужен Redis и т.п.
 *
 * TtlCache — a small in-memory cache for places where 'use cache' isn't available (Proxy).
 * Conceptually — WP transients, but in the Node.js process memory.
 *
 * What it does (and what it's called — useful in interviews):
 *
 *  • TTL — an entry is "fresh" for ttlMs milliseconds.
 *  • Stale-while-revalidate (SWR) — for staleMs more after the TTL we return the old value
 *    INSTANTLY and fetch a fresh one in the background. The user doesn't wait for WP.
 *  • Stale-if-error — if the background refresh fails, keep serving the old value.
 *  • Request coalescing (single-flight) — 50 concurrent requests for the same key
 *    = 1 request to WP; the rest await the same Promise. Protects against a "cache stampede".
 *  • Negative caching — "not found" is cached too, but shorter (ttlFor),
 *    so a new post shows up quickly while junk URLs don't hammer WP.
 *  • LRU eviction — at most maxEntries keys; the least recently read one is dropped.
 *    A JS Map keeps insertion order: delete + set = "move to the end".
 *  • hit/miss/stale stats — shows the cache actually works.
 *
 * Limitation (honestly): the cache lives in the memory of ONE process. On serverless/multiple
 * instances each has its own cache — fine for "does this URL exist", but
 * shared state needs Redis or similar.
 */

export interface TtlCacheOptions<V> {
  /** Сколько запись считается свежей. / How long an entry stays fresh. */
  ttlMs: number;
  /** Сколько ещё после TTL можно отдавать устаревшее, обновляя в фоне. / How long after the TTL a stale value may be served while refreshing in the background. */
  staleMs?: number;
  /** Предел числа ключей (LRU). / Max number of keys (LRU). */
  maxEntries?: number;
  /** Свой TTL для конкретного значения — например, короче для null («не найдено»). / Per-value TTL — e.g. shorter for null ("not found"). */
  ttlFor?: (value: V) => number;
}

/** Как был получен ответ — удобно отдавать в заголовке для отладки. / How the response was obtained — handy to expose in a header for debugging. */
export type CacheStatus = "HIT" | "STALE" | "MISS";

interface Entry<V> {
  value: V;
  /** До этого момента — свежее. / Fresh until this moment. */
  freshUntil: number;
  /** До этого момента — можно отдать как устаревшее. / Can be served as stale until this moment. */
  staleUntil: number;
}

export class TtlCache<V> {
  // `#` — настоящие приватные поля JS (не только для TS, но и в рантайме).
  // `#` — real JS private fields (enforced at runtime too, not just by TS).
  readonly #entries = new Map<string, Entry<V>>();
  readonly #inflight = new Map<string, Promise<V>>();
  readonly #opts: Required<Omit<TtlCacheOptions<V>, "ttlFor">> & Pick<TtlCacheOptions<V>, "ttlFor">;
  readonly #stats = { hits: 0, stale: 0, misses: 0, errors: 0 };

  constructor(options: TtlCacheOptions<V>) {
    this.#opts = { staleMs: 0, maxEntries: 500, ...options };
  }

  /**
   * Главный метод: вернуть значение по ключу, при необходимости загрузив его через loader.
   * Возвращает и значение, и статус — чтобы можно было показать его в заголовке ответа.
   *
   * Main method: return the value for a key, loading it via loader if needed.
   * Returns both the value and the status — so it can be shown in a response header.
   */
  async get(key: string, loader: () => Promise<V>): Promise<{ value: V; status: CacheStatus }> {
    const now = Date.now();
    const entry = this.#entries.get(key);

    if (entry && now < entry.freshUntil) {
      this.#stats.hits++;
      this.#touch(key, entry);
      return { value: entry.value, status: "HIT" };
    }

    if (entry && now < entry.staleUntil) {
      this.#stats.stale++;
      this.#touch(key, entry);
      // Фоновое обновление. void — «результат сознательно не ждём».
      // Background refresh. void — "intentionally not awaiting the result".
      // catch обязателен: иначе необработанный reject уронит процесс.
      // catch is required: otherwise an unhandled rejection would crash the process.
      void this.#load(key, loader).catch(() => {});
      return { value: entry.value, status: "STALE" };
    }

    this.#stats.misses++;
    return { value: await this.#load(key, loader), status: "MISS" };
  }

  /** Сбросить ключ (или всё) — пригодится для вебхука из WP на save_post. / Invalidate a key (or everything) — useful for a WP webhook on save_post. */
  invalidate(key?: string): void {
    if (key === undefined) this.#entries.clear();
    else this.#entries.delete(key);
  }

  stats() {
    return { ...this.#stats, size: this.#entries.size };
  }

  /** Single-flight: если загрузка ключа уже идёт — возвращаем тот же Promise. / Single-flight: if the key is already loading — return the same Promise. */
  #load(key: string, loader: () => Promise<V>): Promise<V> {
    const running = this.#inflight.get(key);
    if (running) return running;

    const promise = loader()
      .then((value) => {
        this.#set(key, value);
        return value;
      })
      .catch((err: unknown) => {
        this.#stats.errors++;
        // Stale-if-error: старое значение (если было) остаётся в кэше до staleUntil.
        // Stale-if-error: the old value (if any) stays in the cache until staleUntil.
        throw err;
      })
      .finally(() => this.#inflight.delete(key));

    this.#inflight.set(key, promise);
    return promise;
  }

  #set(key: string, value: V): void {
    const ttl = this.#opts.ttlFor?.(value) ?? this.#opts.ttlMs;
    const now = Date.now();
    this.#entries.delete(key);
    this.#entries.set(key, {
      value,
      freshUntil: now + ttl,
      staleUntil: now + ttl + this.#opts.staleMs,
    });
    // LRU: первый ключ в Map — самый давно использованный.
    // LRU: the first key in the Map is the least recently used.
    while (this.#entries.size > this.#opts.maxEntries) {
      const oldest = this.#entries.keys().next().value;
      if (oldest === undefined) break;
      this.#entries.delete(oldest);
    }
  }

  /** Переместить ключ в конец Map — «использован только что». / Move the key to the end of the Map — "just used". */
  #touch(key: string, entry: Entry<V>): void {
    this.#entries.delete(key);
    this.#entries.set(key, entry);
  }
}
