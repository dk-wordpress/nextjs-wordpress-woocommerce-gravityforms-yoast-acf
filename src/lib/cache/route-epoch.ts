/**
 * «Эпоха» кэшей маршрутизации. Proxy держит свои кэши в памяти (TtlCache: какие пути существуют),
 * а вебхук /api/revalidate сбрасывает только кэш Next (revalidateTag). Чтобы модель инвалидации была одна,
 * вебхук увеличивает счётчик, а proxy при расхождении чистит свои кэши.
 * globalThis — общий для proxy и route handler в одном процессе Node (у них разные бандлы,
 * поэтому обычная переменная модуля не подошла бы). На serverless у каждого инстанса свой счётчик —
 * там помогают короткие TTL.
 *
 * Routing cache "epoch". Proxy keeps its own in-memory caches (TtlCache: which paths exist),
 * while the /api/revalidate webhook only clears Next's cache (revalidateTag). To keep one invalidation model
 * the webhook bumps a counter and proxy clears its caches when it changes.
 * globalThis is shared by proxy and route handlers within one Node process (they're different bundles,
 * so a plain module variable wouldn't work). On serverless each instance has its own counter —
 * short TTLs cover that case.
 */
const KEY = Symbol.for("headless.routeEpoch");
type Holder = { [KEY]?: number };

export function routeEpoch(): number {
  return (globalThis as Holder)[KEY] ?? 0;
}

export function bumpRouteEpoch(): void {
  (globalThis as Holder)[KEY] = routeEpoch() + 1;
}
