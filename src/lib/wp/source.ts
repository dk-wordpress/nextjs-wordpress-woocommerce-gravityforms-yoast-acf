import "server-only";

import { WP_API } from "./config";
import { graphqlSource } from "./graphql";
import { restSource } from "./rest";
import type { WpApi, WpSource } from "./types";

// Record<WpApi, WpSource> — TS проверит, что для КАЖДОГО значения WpApi есть реализация.
// Record<WpApi, WpSource> — TS checks there is an implementation for EVERY WpApi value.
export const sources: Record<WpApi, WpSource> = {
  rest: restSource,
  graphql: graphqlSource,
};

/**
 * Активный источник без кэша и WpResult — для Proxy.
 * Отдельный модуль, чтобы Proxy не тянул index.ts с 'use cache' и cacheLife
 * (в Proxy директивы не работают).
 *
 * The active source without cache and WpResult — for the Proxy.
 * A separate module so the Proxy doesn't pull in index.ts with 'use cache' and cacheLife
 * (directives don't work in the Proxy).
 */
export function getRawSource(): WpSource {
  return sources[WP_API];
}
