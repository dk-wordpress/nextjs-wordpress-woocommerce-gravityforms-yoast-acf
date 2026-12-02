/**
 * Простой лимит запросов в памяти (fixed window) — второй рубеж после Turnstile.
 * Ограничения: память одного процесса — сбрасывается при рестарте и не делится между инстансами.
 * Для нескольких инстансов — Redis/Upstash или Rate Limiting в Cloudflare.
 * Аналог в WP — счётчик в transient, как в Limit Login Attempts.
 *
 * A simple in-memory rate limit (fixed window) — the second line after Turnstile.
 * Limits: one process's memory — reset on restart and not shared between instances.
 * For several instances — Redis/Upstash or Cloudflare Rate Limiting.
 * The WP equivalent is a counter in a transient, like Limit Login Attempts.
 */
type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();
const MAX_KEYS = 10_000; // защита памяти от потока уникальных ключей / memory guard against a flood of unique keys

export type LimitResult = { ok: boolean; retryAfter: number };

export function rateLimit(key: string, max: number, windowMs: number, now = Date.now()): LimitResult {
  let b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    if (buckets.size >= MAX_KEYS) sweep(now);
    b = { count: 0, resetAt: now + windowMs };
    buckets.set(key, b);
  }
  b.count++;
  return { ok: b.count <= max, retryAfter: Math.max(0, Math.ceil((b.resetAt - now) / 1000)) };
}

function sweep(now: number) {
  for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
  // Всё ещё переполнено — выкидываем самые старые (Map хранит порядок вставки).
  // Still full — drop the oldest (Map keeps insertion order).
  for (const k of buckets.keys()) {
    if (buckets.size < MAX_KEYS) break;
    buckets.delete(k);
  }
}

/** Для тестов. / For tests. */
export function resetRateLimits() {
  buckets.clear();
}

/** Лимиты по действиям: [попыток, окно мс]. / Per-action limits: [attempts, window ms]. */
export const LIMITS = {
  login: [10, 15 * 60_000],
  register: [5, 60 * 60_000],
  lostPassword: [5, 15 * 60_000],
  comment: [10, 10 * 60_000],
  form: [10, 10 * 60_000],
  checkout: [10, 10 * 60_000],
  postPassword: [10, 15 * 60_000],
  coupon: [20, 10 * 60_000],
  // Корзина: щедро для людей, но не для скрипта. / Cart: generous for people, not for a script.
  cart: [120, 60_000],
} as const satisfies Record<string, readonly [number, number]>;

export const RATE_LIMIT_ERROR = "Too many attempts. Please wait a few minutes and try again.";
