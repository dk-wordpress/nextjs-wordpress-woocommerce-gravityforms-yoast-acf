import "server-only";

import { TAG } from "@/lib/cache-tags";

import { WP_URL, authHeaders } from "./config";
import { wpFetch } from "./http";

/**
 * Проверка контракта с плагином dk-headless через GET headless/v1/meta.
 * Фронт и плагин деплоятся отдельно, а знание о URL и кэш-тегах есть в обоих — здесь ловим расхождения:
 * • версия API плагина — та, под которую написан фронт;
 * • словарь кэш-тегов совпадает (иначе вебхук шлёт теги, которые фронт отбросит, — тихо устаревший кэш);
 * Базы URL отсюда же берёт routing.ts — фронт подстраивается под «Постоянные ссылки» сам.
 * Результат показывает /api/ready и пишется в лог при старте сервера (instrumentation.ts).
 *
 * The contract check with the dk-headless plugin via GET headless/v1/meta.
 * The frontend and the plugin deploy separately, and both know about URLs and cache tags — here we catch drift:
 * • the plugin's API version is the one this frontend was written for;
 * • the cache tag vocabulary matches (otherwise the webhook sends tags the frontend drops — silently stale cache);
 * routing.ts takes URL bases from here too — the frontend follows the Permalinks settings by itself.
 * /api/ready shows the result; it's also logged on server start (instrumentation.ts).
 */
export const SUPPORTED_API = 1;

export interface PluginMeta {
  version: string;
  api: number;
  modules: Record<string, boolean>;
  tags: { static: string[]; patterns: string[] };
  routing: {
    category: string;
    tag: string;
    author: string;
    date: string;
    product?: string;
    myAccount?: string;
    /** Начало структуры записей и флаг Disable Blog. / Post structure start and the Disable Blog flag. */
    posts?: string;
    blog?: boolean;
    types?: import("./routing").ContentTypeInfo[];
    taxonomies?: import("./routing").CustomTaxonomyInfo[];
  };
}

/** Ожидаемые шаблоны тегов — те же, что генерирует cache-tags.ts. / Expected tag patterns — the same as cache-tags.ts makes. */
const TAG_PATTERNS = ["comments-{id}", "product-{slug}", "gf-{id}"];

export async function fetchPluginMeta(): Promise<PluginMeta> {
  const res = await wpFetch(`${WP_URL}/wp-json/headless/v1/meta`, { headers: authHeaders(), timeoutMs: 3_000 });
  if (!res.ok) throw new Error(`meta: WP REST ${res.status}`);
  return (await res.json()) as PluginMeta;
}

/** Список расхождений (пусто — всё совпадает). Чистая функция — покрыта тестами. / A list of mismatches (empty — all good). Pure — tested. */
export function contractProblems(meta: PluginMeta): string[] {
  const problems: string[] = [];
  if (meta.api !== SUPPORTED_API) {
    problems.push(`plugin API v${meta.api}, frontend expects v${SUPPORTED_API} (plugin ${meta.version})`);
  }
  const ours = Object.values(TAG).sort().join(",");
  const theirs = [...meta.tags.static].sort().join(",");
  if (ours !== theirs) problems.push(`cache tags differ: frontend [${ours}] vs plugin [${theirs}]`);
  if ([...meta.tags.patterns].sort().join(",") !== [...TAG_PATTERNS].sort().join(",")) {
    problems.push(`cache tag patterns differ: plugin [${meta.tags.patterns.join(",")}]`);
  }
  return problems;
}
