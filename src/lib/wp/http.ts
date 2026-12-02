import "server-only";

import { WpRequestError } from "./errors";
import type { WpApi } from "./types";

/**
 * Все запросы к WordPress/WooCommerce — через wpFetch: единая точка для таймаута, circuit breaker и request-id.
 *
 * • Таймаут: медленный WP не держит рендер и proxy бесконечно (чтение 8 с, запись 15 с).
 * • Circuit breaker («автомат»): после 5 сбоев подряд (сеть, таймаут, 5xx) 30 секунд не ходим в WP вовсе —
 *   сразу ошибка. Без него при упавшем WP каждый запрос ждал бы таймаут, а соединения и воркеры кончились бы.
 *   Через 30 с — одна пробная попытка (half-open): удалась → снова работаем.
 * • X-Request-Id: один id на запрос — его видно в логах Next и (если логировать) в WP; по нему сшиваем события.
 * Состояние — в globalThis: общее для proxy, рендера и route handlers одного процесса.
 *
 * Every WordPress/WooCommerce request goes through wpFetch: one place for the timeout, circuit breaker and request id.
 *
 * • Timeout: a slow WP can't hold rendering and the proxy forever (read 8 s, write 15 s).
 * • Circuit breaker: after 5 failures in a row (network, timeout, 5xx) we don't call WP at all for 30 s —
 *   we fail fast. Without it, with WP down every request would wait for the timeout and exhaust connections/workers.
 *   After 30 s — one probe (half-open): it succeeds → back to normal.
 * • X-Request-Id: one id per request — visible in Next logs and (if logged) in WP; it ties events together.
 * State lives in globalThis: shared by the proxy, rendering and route handlers of one process.
 */
const READ_TIMEOUT_MS = 8_000;
const WRITE_TIMEOUT_MS = 15_000;
const FAILURE_THRESHOLD = 5;
const OPEN_MS = 30_000;

type Breaker = { failures: number; openUntil: number };
const KEY = Symbol.for("headless.wpBreaker");
const breaker = ((globalThis as { [KEY]?: Breaker })[KEY] ??= { failures: 0, openUntil: 0 });

export interface WpFetchOptions extends RequestInit {
  /** Свой таймаут (мс). / A custom timeout (ms). */
  timeoutMs?: number;
  /** Для текста ошибки. / For the error text. */
  api?: WpApi;
}

/** Состояние автомата — для /api/ready и тестов. / Breaker state — for /api/ready and tests. */
export function breakerState(): { open: boolean; failures: number } {
  return { open: isOpen(), failures: breaker.failures };
}

/**
 * Разомкнут ли автомат. Date.now() читаем ТОЛЬКО если он когда-то размыкался (openUntil > 0):
 * Next 16 с Cache Components запрещает «нестабильные» значения (Date.now, random) при пререндере —
 * в обычном режиме (WP жив) время не трогаем вовсе, и страницы остаются статическими.
 *
 * Is the breaker open. Date.now() is read ONLY if it has ever opened (openUntil > 0):
 * Next 16 with Cache Components forbids "unstable" values (Date.now, random) during prerendering —
 * in normal operation (WP is up) we never touch the clock, so pages stay static.
 */
function isOpen(): boolean {
  if (breaker.openUntil === 0) return false;
  if (Date.now() < breaker.openUntil) return true;
  breaker.openUntil = 0; // половина пути: пробуем снова (half-open) / half-open: try again
  return false;
}

/** Request id без случайности (см. isOpen): процесс + счётчик. / A request id without randomness (see isOpen): process + counter. */
let sequence = 0;
const requestIdPrefix = `${process.pid.toString(36)}-`;

/** Для тестов. / For tests. */
export function resetBreaker(): void {
  breaker.failures = 0;
  breaker.openUntil = 0;
}

function recordFailure() {
  breaker.failures += 1;
  if (breaker.failures >= FAILURE_THRESHOLD) breaker.openUntil = Date.now() + OPEN_MS;
}

export async function wpFetch(url: string, options: WpFetchOptions = {}): Promise<Response> {
  const { timeoutMs, api = "rest", ...init } = options;
  const endpoint = url.replace(/^https?:\/\/[^/]+/, "");
  if (isOpen()) {
    throw new WpRequestError("WordPress is temporarily unavailable (circuit open)", { api, endpoint, status: 503 });
  }
  const write = Boolean(init.method && init.method !== "GET");
  const requestId = requestIdPrefix + (++sequence).toString(36);
  const headers = new Headers(init.headers);
  headers.set("X-Request-Id", requestId);

  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      headers,
      signal: AbortSignal.timeout(timeoutMs ?? (write ? WRITE_TIMEOUT_MS : READ_TIMEOUT_MS)),
    });
  } catch (err) {
    recordFailure();
    const timedOut = err instanceof Error && err.name === "TimeoutError";
    console.warn(JSON.stringify({ level: "warn", msg: timedOut ? "wp timeout" : "wp network error", endpoint, requestId }));
    throw new WpRequestError(timedOut ? "WordPress did not respond in time" : "Could not reach WordPress", {
      api,
      endpoint,
    });
  }
  // 5xx — сбой сервера (считаем); 4xx — ответ по делу (404, 401), автомат не трогаем.
  // 5xx is a server failure (counted); 4xx is a real answer (404, 401) — the breaker isn't affected.
  if (res.status >= 500) recordFailure();
  else breaker.failures = 0;
  return res;
}
