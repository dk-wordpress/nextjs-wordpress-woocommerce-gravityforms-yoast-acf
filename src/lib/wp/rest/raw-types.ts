/**
 * «Сырые» типы ответов WP REST API — только поля, которые запрашиваем (_fields). Мапятся в доменные типы в index.ts.
 *
 * "Raw" WP REST API response types — only the fields we request (_fields). Mapped to domain types in index.ts.
 */
// ── «Сырые» типы ответов REST API ────────────────────────────
// Описываем только поля, которые реально запрашиваем через _fields.
// Это контракт с внешним миром: если WP вернёт другое — увидим в рантайме,
// поэтому позже можно добавить валидацию (например, zod).
// ── "Raw" REST API response types ────────────────────────────
// We describe only the fields we actually request via _fields.
// This is a contract with the outside world: if WP returns something else, we'll see it at runtime,
// so validation (e.g. zod) can be added later — TS types disappear after compilation.

export interface RestIndex {
  name: string;
  description: string;
  url: string;
  /** Пустая строка, если значок не задан. / Empty string if no icon is set. */
  site_icon_url: string;
  timezone_string: string;
  gmt_offset: number | string;
  /** Добавлены плагином dk-headless (фильтр rest_index). / Added by the dk-headless plugin (rest_index filter). */
  date_format?: string;
  time_format?: string;
  start_of_week?: number;
  locale?: string;
}

// Ответ нашего плагина: headless-wp-helper-plugin: App/Module/Menus.php
// Response of our plugin: headless-wp-helper-plugin: App/Module/Menus.php
export interface HeadlessMenuResponse {
  location: string;
  menu: { id: number; name: string; slug: string } | null;
  items: {
    id: number;
    parent: number;
    order: number;
    title: string;
    url: string;
    target: string;
  }[];
}

// Ответ нашего плагина: headless-wp-helper-plugin: App/Module/AcfOptions.php
// (ACF не отдаёт страницы опций в REST — только в GraphQL).
// Response of our plugin: headless-wp-helper-plugin: App/Module/AcfOptions.php
// (ACF doesn't expose options pages in REST — only in GraphQL).
export interface HeadlessOptionsResponse {
  footer_copyright_text: string;
}

// Ответ плагина: headless-wp-helper-plugin: App/Module/Reading.php
// (ядро /wp/v2/settings доступно только админу).
// plugin response: headless-wp-helper-plugin: App/Module/Reading.php
// (core /wp/v2/settings is admin-only).
export interface HeadlessReadingResponse {
  show_on_front: string;
  page_on_front: number;
  page_for_posts: number;
  posts_per_page: number;
  blog_public: boolean;
}

// _embed=wp:featuredmedia — WP вкладывает объект картинки прямо в ответ (_embedded),
// вместо отдельного запроса к /wp/v2/media/{id}. Аналог get_the_post_thumbnail().
// _embed=wp:featuredmedia — WP embeds the image object right into the response (_embedded)
// instead of a separate request to /wp/v2/media/{id}. Similar to get_the_post_thumbnail().
export interface RestEmbeddedMedia {
  source_url?: string;
  alt_text?: string;
  media_details?: { width?: number; height?: number };
}

export interface RestEmbedded {
  _embedded?: {
    "wp:featuredmedia"?: RestEmbeddedMedia[];
    "wp:term"?: RestTermRef[][];
  };
}

/** Термин из _embedded["wp:term"] и из /wp/v2/categories|tags. / Term from _embedded["wp:term"] and from /wp/v2/categories|tags. */
export interface RestTermRef {
  id: number;
  name: string;
  link: string;
  taxonomy?: string;
  count?: number;
  parent?: number;
}

export interface RestPost extends RestEmbedded {
  id: number;
  slug: string;
  date: string;
  link: string;
  title: { rendered: string };
  /** У страниц поля нет (нет поддержки excerpt). / Pages don't have it (no excerpt support). */
  excerpt?: { rendered: string };
  /** Контент нужен только чтобы достать медиа/ссылку для превью post formats. / Content is only needed to extract media/link for post format previews. */
  content: { rendered: string };
  format: string;
  sticky?: boolean;
}

// Yoast SEO добавляет к записям/страницам поле yoast_head_json — всё, что он выводит в <head>.
// Yoast SEO adds a yoast_head_json field to posts/pages — everything it prints in <head>.
export interface YoastHeadJson {
  title?: string;
  description?: string;
  canonical?: string;
  robots?: { index?: string; follow?: string };
  og_title?: string;
  og_description?: string;
  og_type?: string;
  og_image?: { url: string; width?: number; height?: number }[];
  twitter_title?: string;
  twitter_description?: string;
  twitter_image?: string;
  twitter_card?: string;
  twitter_site?: string;
  og_site_name?: string;
  og_locale?: string;
  article_published_time?: string;
  article_modified_time?: string;
  author?: string;
  schema?: unknown;
}

export interface RestSingular extends RestEmbedded {
  id: number;
  slug: string;
  date: string;
  link: string;
  title: { rendered: string };
  content: { rendered: string; protected?: boolean };
  /** Только у записей; у страниц поля нет. / Posts only; pages don't have this field. */
  format?: string;
  yoast_head_json?: YoastHeadJson | null;
  /** Плагин dk-headless (ACF Flexible Content). / The dk-headless plugin. */
  headless_sections?: unknown;
}

export interface RestUser {
  id: number;
  name: string;
  slug: string;
  description: string;
  link: string;
  avatar_urls?: Record<string, string>;
  yoast_head_json?: YoastHeadJson | null;
}

export interface RestTerm {
  id: number;
  name: string;
  slug: string;
  description: string;
  link: string;
  count: number;
  yoast_head_json?: YoastHeadJson | null;
}

/** Ответ headless/v1/comments/{id} — snake_case, как принято в REST WP. / headless/v1/comments/{id} response — snake_case, as is customary in WP REST. */
export interface RestCommentThread {
  open: boolean;
  count: number;
  page: number;
  total_pages: number;
  settings: {
    require_name_email: boolean;
    registration: boolean;
    threaded: boolean;
    max_depth: number;
    show_avatars: boolean;
    cookies_opt_in: boolean;
    login_url: string;
    // Поля появились в новой версии плагина — у старой их нет (?).
    // The fields appeared in a newer plugin version — the old one doesn't have them (?).
    review_rating_enabled?: boolean;
    review_rating_required?: boolean;
    review_verified_only?: boolean;
  };
  comments: {
    id: number;
    parent: number;
    depth: number;
    author: string;
    author_url: string | null;
    date: string;
    content: string;
    avatar: string | null;
  }[];
}
