import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import { CONTENT_CACHE } from "./cache-life";

import { TAG, commentsTag } from "@/lib/cache-tags";

import { WP_API, WP_URL } from "./config";
import { toErrorInfo, type WpResult } from "./errors";
import { sources } from "./source";
import type {
  CommentInput,
  CommentSubmitResult,
  CommentThread,
  MenuItem,
  MenuLocation,
  PostList,
  PostFilter,
  ReadingSettings,
  SiteSettings,
  Taxonomy,
  TermListItem,
  ThemeOptions,
  WpApi,
  WpPage,
  WpPost,
  WpAuthor,
  WpTerm,
} from "./types";
import { fetchContentItem, fetchContentList, fetchCustomTerm } from "./rest";
import {
  DEFAULT_ROUTING,
  fetchRouting,
  type ContentTypeInfo,
  type CustomTaxonomyInfo,
  type Routing,
} from "./routing";
import { DEFAULT_DATE_FORMAT, DEFAULT_TIME_FORMAT, formatWpDate } from "./wp-date";

// ─────────────────────────────────────────────────────────────
// Единственная точка входа для компонентов.
// Компоненты импортируют ТОЛЬКО отсюда и не знают, REST там или GraphQL.
//
// The single entry point for components.
// Components import ONLY from here and don't know whether it's REST or GraphQL.
// ─────────────────────────────────────────────────────────────

export { AUTHOR_BASE, DATE_BASE, SITE_URL, TAXONOMY_BASE } from "./config";

// Все доменные типы — одним реэкспортом (TS 5: export type *), без второго списка, который надо держать в синхроне.
// All domain types in one re-export (TS 5: export type *), no second list to keep in sync.
export type * from "./types";
export {
  DEFAULT_ROUTING,
  taxonomyBase,
  type ContentTypeInfo,
  type CustomTaxonomyInfo,
  type Routing,
} from "./routing";
export { getErrorKind } from "./errors";
export type { WpErrorInfo, WpErrorKind, WpResult } from "./errors";

/** Какой API сейчас активен — удобно показывать в UI во время обучения. / Which API is active right now — handy to show in the UI while learning. */
export function getActiveApi(): WpApi {
  return WP_API;
}

// ── Безопасная обёртка ───────────────────────────────────────
// Любая ошибка (403, 500, сеть упала, GraphQL errors) превращается
// в { ok: false, data: fallback, error } — страница рендерится дальше.
// Generic <T>: тип fallback и тип результата fn обязаны совпадать.
//
// ── Safe wrapper ──
// Any error (403, 500, network down, GraphQL errors) becomes
// { ok: false, data: fallback, error } — the page keeps rendering.
// Generic <T>: the fallback type and fn's result type must match.
export async function attempt<T>(
  label: string,
  fallback: T,
  fn: () => Promise<T>,
): Promise<WpResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (err) {
    const error = toErrorInfo(err, WP_API, label);
    // warn, а не error: ошибка ожидаемая и обработана (есть fallback и плашка в UI).
    // warn, not error: the error is expected and handled (fallback + UI notice).
    // console.error в dev Next пересылает в браузер и показывает как «Issue».
    // In dev, Next forwards console.error to the browser and shows it as an "Issue".
    console.warn(
      `[wp:${error.api}] ${label}: failed to load — ${error.message}` +
        (error.endpoint ? ` (${error.endpoint})` : ""),
    );
    return { ok: false, data: fallback, error };
  }
}

// ── Кэширование ──────────────────────────────────────────────
// 'use cache' кэширует результат функции; аргументы становятся ключом кэша.
// `api` передаём аргументом, чтобы результаты REST и GraphQL не перепутались.
//
// Ошибки НЕ бросаем наружу из кэшированной функции, а возвращаем значением (WpResult):
//   • брошенная из 'use cache' ошибка в продакшене теряет текст (защита от утечек),
//     и свой класс WpRequestError превращается в безликий Error;
//   • Next рекомендует «ожидаемые» ошибки (WP недоступен) моделировать как значения.
// Чтобы ошибка не залипла в кэше, время жизни выбираем по результату:
// успех — "minutes", ошибка — ERROR_CACHE (через 10 сек пробуем снова в фоне).
// Это «conditional cache lifetimes» из документации cacheLife.
//
// Почему не пресет "seconds": его expire = 1 мин, а всё с expire < 5 мин Next
// исключает из пререндера («dynamic hole») и требует <Suspense> вокруг.
// expire: 300 оставляет блок статическим, а revalidate: 10 — быстро повторяет запрос.
//
// ── Caching ──
// 'use cache' caches the function's result; the arguments become the cache key.
// We pass `api` as an argument so REST and GraphQL results don't get mixed up.
//
// Errors are NOT thrown out of the cached function, they're returned as a value (WpResult):
//   • an error thrown from 'use cache' loses its message in production (leak protection),
//     and our WpRequestError class turns into a generic Error;
//   • Next recommends modeling "expected" errors (WP unavailable) as values.
// So an error doesn't get stuck in the cache, we pick the lifetime by the result:
// success — "minutes", error — ERROR_CACHE (retry in the background after 10 s).
// These are the "conditional cache lifetimes" from the cacheLife docs.
//
// Why not the "seconds" preset: its expire = 1 min, and Next excludes anything with expire < 5 min
// from prerendering (a "dynamic hole") and requires a <Suspense> around it.
// expire: 300 keeps the block static, while revalidate: 10 retries quickly.
// (Аналогия с WP: transient с коротким сроком для ошибки и длинным — для успеха.)
// (WP analogy: a transient with a short expiration for failures, a long one for successes.)
export const ERROR_CACHE = { stale: 30, revalidate: 10, expire: 300 };


/**
 * Время жизни кэша по результату: успех — "minutes", ошибка — ERROR_CACHE (чтобы не залипла).
 * Вызывается ВНУТРИ функции с 'use cache' — cacheLife берёт текущую кэш-область из контекста вызова,
 * поэтому хелпер можно вынести, а 'use cache' остаётся в каждой функции (это директива, её не вынести).
 *
 * Cache lifetime by result: success — "minutes", error — ERROR_CACHE (so it doesn't stick).
 * Called INSIDE a 'use cache' function — cacheLife picks up the current cache scope from the call context,
 * so the helper can be shared, while 'use cache' stays in each function (it's a directive, it can't move).
 */
export function withLifetime<T>(result: WpResult<T>): WpResult<T> {
  if (result.ok) cacheLife(CONTENT_CACHE);
  else cacheLife(ERROR_CACHE);
  return result;
}

// Кэш данных WP — "use cache: remote": общий для всех серверов (на Vercel — их Runtime Cache), а не память
// одной serverless-функции, которая гаснет после запроса. Иначе почти каждая новая страница снова ходит в WP.
// Поиск и фильтры (cachedPosts) остаются "use cache": у них слишком много уникальных ключей, общий кэш не поможет.
// Локально (next dev/start без cacheHandlers) remote — тот же кэш в памяти, разницы нет.
// WP data cache — "use cache: remote": shared by all servers (on Vercel — its Runtime Cache), not the memory
// of one serverless function that dies after the request. Otherwise almost every new page hits WP again.
// Search and filters (cachedPosts) stay "use cache": too many unique keys for a shared cache to help.
// Locally (next dev/start without cacheHandlers) remote is the same in-memory cache — no difference.
async function cachedSiteSettings(api: WpApi): Promise<WpResult<SiteSettings>> {
  "use cache: remote";
  cacheTag(TAG.wp, TAG.settings);
  const result = await attempt("Site settings", FALLBACK_SETTINGS, () =>
    sources[api].getSiteSettings(),
  );
  return withLifetime(result);
}

async function cachedMenu(
  api: WpApi,
  location: MenuLocation,
): Promise<WpResult<MenuItem[]>> {
  "use cache: remote";
  cacheTag(TAG.wp, TAG.menus);
  const result = await attempt(`Menu "${location}"`, [], () =>
    sources[api].getMenu(location),
  );
  return withLifetime(result);
}

async function cachedThemeOptions(api: WpApi): Promise<WpResult<ThemeOptions>> {
  "use cache: remote";
  cacheTag(TAG.wp, TAG.settings);
  const result = await attempt("Theme options", FALLBACK_THEME_OPTIONS, () =>
    sources[api].getThemeOptions(),
  );
  return withLifetime(result);
}

const FALLBACK_THEME_OPTIONS: ThemeOptions = { footerCopyright: null };

const FALLBACK_SETTINGS: SiteSettings = {
  title: "WordPress",
  description: "",
  url: WP_URL,
  iconUrl: null,
  dateFormat: DEFAULT_DATE_FORMAT,
  timeFormat: DEFAULT_TIME_FORMAT,
  timeZone: "+00:00",
  locale: "en-US",
  startOfWeek: 1,
};

export function getSiteSettings(): Promise<WpResult<SiteSettings>> {
  return cachedSiteSettings(WP_API);
}

export function getMenu(location: MenuLocation): Promise<WpResult<MenuItem[]>> {
  return cachedMenu(WP_API, location);
}

export function getThemeOptions(): Promise<WpResult<ThemeOptions>> {
  return cachedThemeOptions(WP_API);
}

// ── Настройки чтения, записи, страницы ───────────────────────
// ── Reading settings, posts, pages ───────────────────────

// Если настройки не загрузились — ведём себя как свежий WP: на главной последние записи.
// If the settings failed to load — behave like a fresh WP: latest posts on the homepage.
const FALLBACK_READING: ReadingSettings = {
  showOnFront: "posts",
  pageOnFront: null,
  pageForPosts: null,
  postsPerPage: 10,
  blogPublic: true,
};

async function cachedReadingSettings(
  api: WpApi,
): Promise<WpResult<ReadingSettings>> {
  "use cache: remote";
  cacheTag(TAG.wp, TAG.settings);
  const result = await attempt("Reading settings", FALLBACK_READING, () =>
    sources[api].getReadingSettings(),
  );
  return withLifetime(result);
}

export function getReadingSettings(): Promise<WpResult<ReadingSettings>> {
  return cachedReadingSettings(WP_API);
}

// filter — объект; 'use cache' сериализует аргументы в ключ, так что
// { kind: "category", id: 5 } и { kind: "search", query: "x" } кэшируются раздельно.
// filter is an object; 'use cache' serializes arguments into the key, so { kind: "category", id: 5 } and { kind: "search", query: "x" } are cached separately.
async function cachedPosts(
  api: WpApi,
  page: number,
  perPage: number,
  filter: PostFilter,
): Promise<WpResult<PostList>> {
  "use cache";
  cacheTag(TAG.wp, TAG.content);
  const result = await attempt(
    `Posts, page ${page}`,
    { posts: [], page, totalPages: 0, hasNextPage: false },
    () => sources[api].getPosts({ page, perPage, filter }),
  );
  return withLifetime(result);
}

/** Страница списка записей; размер страницы — из «Blog pages show at most». / A page of the post list; page size comes from "Blog pages show at most". */
// ── Базы URL (Постоянные ссылки) ──
// ── URL bases (Permalinks) ──
async function cachedRouting(): Promise<WpResult<Routing>> {
  "use cache: remote";
  // wp-settings: смена «Постоянных ссылок» в WP сбрасывает этот кэш вебхуком. / Changing Permalinks in WP drops this cache via the webhook.
  cacheTag(TAG.wp, TAG.settings);
  return withLifetime(await attempt("URL bases", DEFAULT_ROUTING, fetchRouting));
}

/** Базы URL из WP; при недоступном WP — значения по умолчанию. / URL bases from WP; defaults while WP is down. */
export async function getRouting(): Promise<Routing> {
  return (await cachedRouting()).data;
}

// ── Даты по «Настройки → Общие» ──
// ── Dates per "Settings → General" ──
/**
 * Форматтер дат сайта: формат даты/времени, часовой пояс и язык из WP — как the_date()/get_the_time().
 * The site's date formatter: date/time format, timezone and language from WP — like the_date()/get_the_time().
 */
export async function getDateFormatter() {
  const { data: s } = await getSiteSettings();
  const opts = { timeZone: s.timeZone, locale: s.locale };
  const fmt = (iso: string | null | undefined, format: string) => (iso ? formatWpDate(iso, format, opts) || null : null);
  return {
    /** «16 января 2023» по формату даты сайта. / By the site's date format. */
    date: (iso: string | null | undefined) => fmt(iso, s.dateFormat),
    /** Дата и время — как у комментариев в WP («… в 9:05 pm»). / Date and time — like WP comments ("… at 9:05 pm"). */
    dateTime: (iso: string | null | undefined) => fmt(iso, `${s.dateFormat} ${s.timeFormat}`),
    /** Любой PHP-формат (например, «F Y» для архива месяца). / Any PHP format (e.g. "F Y" for a month archive). */
    format: fmt,
  };
}

const EMPTY_LIST: PostList = { posts: [], page: 1, totalPages: 0, hasNextPage: false };

// ── Свои типы записей и таксономии (CPT) — всегда через REST ──
// ── Custom post types and taxonomies (CPT) — always over REST ──
async function cachedContentItem(restBase: string, path: string): Promise<WpResult<WpPost | null>> {
  "use cache: remote";
  cacheTag(TAG.wp, TAG.content);
  return withLifetime(await attempt(`${restBase} "${path}"`, null, () => fetchContentItem(restBase, path)));
}

async function cachedContentList(
  restBase: string,
  page: number,
  perPage: number,
  term?: { restBase: string; id: number },
): Promise<WpResult<PostList>> {
  "use cache: remote";
  cacheTag(TAG.wp, TAG.content);
  return withLifetime(
    await attempt(`${restBase} list`, EMPTY_LIST, () => fetchContentList(restBase, page, perPage, term)),
  );
}

async function cachedCustomTerm(restBase: string, path: string) {
  "use cache: remote";
  cacheTag(TAG.wp, TAG.content);
  return withLifetime(await attempt(`${restBase} term "${path}"`, null, () => fetchCustomTerm(restBase, path)));
}

/** Тип записей по имени из «Постоянных ссылок»/meta. / A post type by name. */
export async function getContentType(name: string): Promise<ContentTypeInfo | null> {
  return (await getRouting()).types.find((t) => t.name === name) ?? null;
}

export async function getContentItem(type: ContentTypeInfo, path: string) {
  return cachedContentItem(type.restBase, path);
}

export async function getContentList(type: ContentTypeInfo, page: number, term?: { restBase: string; id: number }) {
  const { data: reading } = await getReadingSettings();
  return cachedContentList(type.restBase, page, reading.postsPerPage, term);
}

export async function getCustomTaxonomy(name: string): Promise<CustomTaxonomyInfo | null> {
  return (await getRouting()).taxonomies.find((t) => t.name === name) ?? null;
}

export async function getCustomTerm(taxonomy: CustomTaxonomyInfo, path: string) {
  return cachedCustomTerm(taxonomy.restBase, path);
}

export async function getPosts(
  page = 1,
  filter: PostFilter = { kind: "all" },
): Promise<WpResult<PostList>> {
  const { data: reading } = await getReadingSettings();
  // Главная лента, первая страница: «прилепленные» записи — сверху, как делает WP_Query на is_home().
  // Запрос sticky не зависит от основного — запускаем оба сразу (Promise.all), а не по очереди.
  // Main feed, first page: sticky posts go on top, like WP_Query does on is_home().
  // The sticky request doesn't depend on the main one — run both at once (Promise.all), not one after another.
  const withSticky = filter.kind === "all" && page === 1;
  const [result, sticky] = await Promise.all([
    cachedPosts(WP_API, page, reading.postsPerPage, filter),
    withSticky ? cachedPosts(WP_API, 1, 100, { kind: "sticky" }) : null,
  ]);
  if (!sticky || !result.ok) return result;
  if (!sticky.ok || sticky.data.posts.length === 0) return result;
  const ids = new Set(sticky.data.posts.map((p) => p.id));
  return {
    ...result,
    data: { ...result.data, posts: [...sticky.data.posts, ...result.data.posts.filter((p) => !ids.has(p.id))] },
  };
}

// Ключ кэша — сериализованные аргументы, поэтому объект { id } / { slug } подходит.
// The cache key is the serialized arguments, so an { id } / { slug } object works.
async function cachedPage(
  api: WpApi,
  by: { id: number } | { path: string },
): Promise<WpResult<WpPage | null>> {
  "use cache: remote";
  cacheTag(TAG.wp, TAG.content);
  const label = "id" in by ? `Page #${by.id}` : `Page "${by.path}"`;
  const result = await attempt(label, null, () => sources[api].getPage(by));
  return withLifetime(result);
}

/** data === null и ok === true → страницы нет (404). ok === false → WP не ответил. / data === null and ok === true → no page (404). ok === false → WP didn't respond. */
export function getPage(
  by: { id: number } | { path: string },
): Promise<WpResult<WpPage | null>> {
  return cachedPage(WP_API, by);
}

async function cachedPost(
  api: WpApi,
  path: string,
): Promise<WpResult<WpPost | null>> {
  "use cache: remote";
  cacheTag(TAG.wp, TAG.content);
  const result = await attempt(`Post "${path}"`, null, () =>
    sources[api].getPost(path),
  );
  return withLifetime(result);
}

/** data === null и ok === true → записи нет (404). / data === null and ok === true → no post (404). */
export function getPost(path: string): Promise<WpResult<WpPost | null>> {
  return cachedPost(WP_API, path);
}

async function cachedTerm(
  api: WpApi,
  taxonomy: Taxonomy,
  path: string,
): Promise<WpResult<WpTerm | null>> {
  "use cache: remote";
  cacheTag(TAG.wp, TAG.content);
  const result = await attempt(`Term "${path}"`, null, () =>
    sources[api].getTerm(taxonomy, path),
  );
  return withLifetime(result);
}

async function cachedAuthor(api: WpApi, slug: string): Promise<WpResult<WpAuthor | null>> {
  "use cache: remote";
  cacheTag(TAG.wp, TAG.content);
  const result = await attempt(`Author "${slug}"`, null, () => sources[api].getAuthor(slug));
  return withLifetime(result);
}

/** Автор по slug (/blog/author/slug) — как get_user_by( 'slug' ). data === null → 404. / Author by slug. data === null → 404. */
export function getAuthor(slug: string): Promise<WpResult<WpAuthor | null>> {
  return cachedAuthor(WP_API, slug);
}

/** Рубрика/метка по пути после префикса ("parent/child"). data === null → 404. / Category/tag by the path after the prefix ("parent/child"). data === null → 404. */
export function getTerm(
  taxonomy: Taxonomy,
  path: string,
): Promise<WpResult<WpTerm | null>> {
  return cachedTerm(WP_API, taxonomy, path);
}

// ── Комментарии ──────────────────────────────────────────────
// ── Comments ──────────────────────────────────────────────

/** Тег кэша обсуждения записи — сбрасываем его после отправки комментария. / The post discussion cache tag — invalidated after a comment is submitted. */
export { commentsTag } from "@/lib/cache-tags";

async function cachedComments(
  api: WpApi,
  postId: number,
  page: number,
): Promise<WpResult<CommentThread | null>> {
  "use cache: remote";
  // cacheTag — «ярлык» записи кэша, как группа в wp_cache_set( $key, $data, $group ).
  // cacheTag is a "label" on a cache entry, like the group in wp_cache_set( $key, $data, $group ).
  // updateTag(commentsTag(id)) в Server Action сбросит все страницы обсуждения разом.
  // updateTag(commentsTag(id)) in a Server Action invalidates all discussion pages at once.
  cacheTag(TAG.wp, commentsTag(postId));
  const result = await attempt(`Comments on #${postId}`, null, () =>
    sources[api].getComments(postId, page),
  );
  return withLifetime(result);
}

/** page = 0 → страница по умолчанию из настроек обсуждения. / page = 0 → the default page from discussion settings. */
export function getComments(
  postId: number,
  page = 0,
): Promise<WpResult<CommentThread | null>> {
  return cachedComments(WP_API, postId, page);
}

/** Без кэша и без attempt(): ошибку валидации WP показываем в форме как есть. / No cache and no attempt(): the WP validation error is shown in the form as is. */
export function submitComment(input: CommentInput): Promise<CommentSubmitResult> {
  return sources[WP_API].submitComment(input);
}

// ── Списки терминов (виджеты сайдбара) ───────────────────────
// ── Term lists (sidebar widgets) ───────────────────────

async function cachedTerms(api: WpApi, taxonomy: Taxonomy): Promise<WpResult<TermListItem[]>> {
  "use cache: remote";
  cacheTag(TAG.wp, TAG.content);
  const label = taxonomy === "category" ? "Categories" : "Tag cloud";
  const result = await attempt(label, [], () => sources[api].getTerms(taxonomy));
  return withLifetime(result);
}

/** Непустые рубрики/метки — аналог wp_list_categories() / wp_tag_cloud(). / Non-empty categories/tags — like wp_list_categories() / wp_tag_cloud(). */
export function getTerms(taxonomy: Taxonomy): Promise<WpResult<TermListItem[]>> {
  return cachedTerms(WP_API, taxonomy);
}
