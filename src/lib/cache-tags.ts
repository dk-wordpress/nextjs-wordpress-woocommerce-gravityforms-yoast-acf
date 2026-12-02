/**
 * Теги кэша ('use cache' + cacheTag) — общий словарь фронта и WP-плагина Headless.
 * Плагин при правке в админке шлёт на /api/revalidate список тегов, а мы сбрасываем их
 * через revalidateTag(). Аналогия с WP: группы wp_cache_set( $key, $data, $group ) —
 * сбросить можно всю группу разом.
 *
 * Файл без "server-only": его импортируют и тесты, и Route Handler.
 *
 * Cache tags ('use cache' + cacheTag) — a shared vocabulary of the frontend and the Headless WP plugin.
 * When something is edited in wp-admin, the plugin sends a list of tags to /api/revalidate, and we
 * purge them via revalidateTag(). WP analogy: groups in wp_cache_set( $key, $data, $group ) —
 * you can flush a whole group at once.
 *
 * No "server-only" here: both the tests and the Route Handler import this file.
 */
export const TAG = {
  /** Всё, что пришло из WordPress («сбросить весь кэш»). / Everything that came from WordPress ("flush all"). */
  wp: "wp",
  /** Название сайта, настройки чтения, опции ACF. / Site title, reading settings, ACF options. */
  settings: "wp-settings",
  /** Меню. / Menus. */
  menus: "wp-menus",
  /** Записи, страницы, рубрики, метки, sitemap. / Posts, pages, categories, tags, sitemap. */
  content: "wp-content",
  /** Каталог WooCommerce, виджеты, настройки оформления заказа. / WooCommerce catalog, widgets, checkout settings. */
  woo: "woo",
} as const;

/** Обсуждение записи / отзывы товара. / Post discussion / product reviews. */
export const commentsTag = (postId: number) => `comments-${postId}`;
/** Страница одного товара. / A single product page. */
export const productTag = (slug: string) => `product-${slug}`;
/** Схема формы Gravity Forms. / A Gravity Forms form schema. */
export const formTag = (id: number) => `gf-${id}`;

// Какие теги вебхук вправе сбросить. Белый список: чужой мусор в revalidateTag не пропускаем.
// Слаг товара в WP может быть в URL-кодировке (кириллица → %d0%bf…), поэтому % тоже разрешён.
// Which tags the webhook may purge. An allowlist: we don't pass arbitrary junk to revalidateTag.
// A WP product slug may be URL-encoded (Cyrillic → %d0%bf…), so % is allowed too.
const VALID = new RegExp(
  `^(${Object.values(TAG).join("|")}|comments-\\d+|gf-\\d+|product-[a-z0-9%_-]{1,200})$`,
);

// `tag is string` — type guard: после true TypeScript сужает unknown до string.
// `tag is string` is a type guard: after `true`, TypeScript narrows unknown to string.
export function isValidTag(tag: unknown): tag is string {
  return typeof tag === "string" && VALID.test(tag);
}
