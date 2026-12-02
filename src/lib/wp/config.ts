// Этот импорт ломает сборку, если файл случайно попадёт в клиентский код.
// Здесь пароль — в браузер ему нельзя.
// This import breaks the build if the file accidentally ends up in client code.
// The password lives here — it must never reach the browser.
import "server-only";

import type { Taxonomy, WpApi } from "./types";

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Environment variable ${name} is not set (see .env.local)`);
  }
  return value;
}

/** Адрес WP без слэша в конце. / WP URL without a trailing slash. */
export const WP_URL = requiredEnv("WP_URL").replace(/\/$/, "");

/**
 * Публичный адрес Next-сайта — для canonical, og:url, sitemap, JSON-LD.
 * Yoast строит ссылки на домен WP; мы подменяем его на этот.
 * Локально по умолчанию — dev-сервер; на проде задать SITE_URL в env.
 *
 * Public URL of the Next site — for canonical, og:url, sitemap, JSON-LD.
 * Yoast builds links to the WP domain; we replace it with this one.
 * Defaults to the dev server locally; set SITE_URL in env in production.
 */
/**
 * Публичные префиксы архивов таксономий — как в ссылках WP (term link).
 * Складываются из двух настроек «Постоянных ссылок»:
 *   • «Префикс рубрик / меток» — пусто → category / tag;
 *   • начало структуры записей до первого %тега% — у нас /blog/%postname%/ → "blog".
 *     WP добавляет его и к архивам (with_front), отсюда /blog/category/markup.
 * Поменяли настройки в WP — поменять здесь. Может быть несколько сегментов.
 *
 * Public taxonomy archive prefixes — as in WP links (term link).
 * They come from two "Permalinks" settings:
 *   • "Category / Tag base" — empty → category / tag;
 *   • the start of the post structure up to the first %tag% — ours is /blog/%postname%/ → "blog".
 *     WP prepends it to archives too (with_front), hence /blog/category/markup.
 * Changed the settings in WP — change them here too. Multiple segments are allowed.
 */
export const TAXONOMY_BASE: Record<Taxonomy, string> = {
  category: "blog/category",
  post_tag: "blog/tag",
};

/**
 * Внутренние маршруты Next (папки app/(blog)/category, app/(blog)/tag). Публичный URL
 * /blog/category/x Proxy переписывает (rewrite) на /category/x — как add_rewrite_rule в WP:
 * адрес в браузере не меняется, а отвечает нужный «шаблон».
 *
 * Internal Next routes (app/(blog)/category, app/(blog)/tag folders). The Proxy rewrites the public URL
 * /blog/category/x to /category/x — like add_rewrite_rule in WP:
 * the browser address stays the same, but the right "template" responds.
 */
/**
 * Префикс архивов по датам: /blog/2023/01 (начало структуры «Постоянных ссылок», как у рубрик).
 * Внутренний маршрут — app/date/[...ymd], Proxy делает rewrite.
 *
 * Date archive prefix: /blog/2023/01 (the start of the permalink structure, like for categories).
 * The internal route is app/date/[...ymd]; the Proxy rewrites to it.
 */
export const DATE_BASE = "blog";

/** Префикс архивов авторов: /blog/author/demo (author_base WP + начало структуры ссылок). / Author archive prefix. */
export const AUTHOR_BASE = "blog/author";

export const TAXONOMY_ROUTE: Record<Taxonomy, string> = {
  category: "category",
  post_tag: "tag",
};

export const SITE_URL = (
  process.env.SITE_URL ?? "http://localhost:3000"
).replace(/\/$/, "");

/**
 * Тот самый переключатель. Меняешь WP_API в .env.local → перезапускаешь dev.
 * `satisfies` проверяет, что массив состоит только из допустимых значений WpApi
 * (в отличие от аннотации типа сохраняет узкий литеральный тип "rest" | "graphql").
 *
 * The switch itself. Change WP_API in .env.local → restart dev.
 * `satisfies` checks that the array contains only valid WpApi values
 * (unlike a type annotation, it keeps the narrow literal type "rest" | "graphql").
 */
const allowedApis = ["rest", "graphql"] as const satisfies readonly WpApi[];

function readApi(): WpApi {
  const raw = process.env.WP_API ?? "rest";
  // Type guard: после этой проверки TS знает, что raw — это WpApi.
  // Type guard: after this check TS knows raw is a WpApi.
  if ((allowedApis as readonly string[]).includes(raw)) return raw as WpApi;
  throw new Error(
    `WP_API="${raw}" — allowed values: ${allowedApis.join(", ")}`,
  );
}

export const WP_API: WpApi = readApi();

/**
 * Basic-авторизация через Application Password. Работает и для REST, и для GraphQL.
 *
 * Basic auth via an Application Password. Works for both REST and GraphQL.
 */
export function authHeaders(): Record<string, string> {
  const user = requiredEnv("WP_USER");
  const password = requiredEnv("WP_APP_PASSWORD");
  const token = Buffer.from(`${user}:${password}`).toString("base64");
  return { Authorization: `Basic ${token}` };
}
