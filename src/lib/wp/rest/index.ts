import "server-only";

import { DEFAULT_DATE_FORMAT, DEFAULT_TIME_FORMAT, wpLocaleToBcp47, wpTimeZone } from "../wp-date";
/**
 * Реализация WpSource поверх WP REST API: запросы + приведение ответов к доменным типам. Сырые типы — raw-types.ts.
 *
 * WpSource implementation over the WP REST API: requests + mapping responses to domain types. Raw types — raw-types.ts.
 */

import { buildSeoMeta } from "../seo-mapper";
import { toSections } from "../sections";
import { dateArchiveRange } from "../date-archive";
import {
  WP_URL,
  authHeaders,
} from "../config";
import { WpRequestError } from "../errors";
import type {
  CommentThread,
  MenuLocation,
  PostFilter,
  PostList,
  PostSummary,
  SeoMeta,
  WpImage,
  WpPage,
  WpPost,
  WpSource,
  WpAuthor,
  WpTerm,
} from "../types";
import {
  buildMenuTree,
  decodeEntities,
  lastSegment,
  pickByPath,
  pickTermByPath,
  autoExcerpt,
  localizeLinks,
  stripThemeOnlyBlocks,
  formatPreview,
  stripTags,
  toHref,
  toExcerpt,
  toPostFormat,
  toTitles,
} from "../utils";
import type {
  RestIndex,
  HeadlessMenuResponse,
  HeadlessOptionsResponse,
  HeadlessReadingResponse,
  RestEmbedded,
  RestTermRef,
  RestPost,
  YoastHeadJson,
  RestSingular,
  RestUser,
  RestTerm,
  RestCommentThread,
} from "./raw-types";
import { wpFetch } from "@/lib/wp/http";

/** _fields для одиночных объектов: _links и _embedded нужны, чтобы _embed сработал вместе с _fields. / _fields for single objects: _links and _embedded are needed for _embed to work together with _fields. */
const SINGULAR_FIELDS =
  "id,slug,date,link,title,content,format,yoast_head_json,headless_sections,_links.wp:featuredmedia,_links.wp:term,_embedded";

// Generic-функция: <T> — тип ответа, который мы ожидаем.
// restRequest<RestIndex>("/") вернёт Promise<{ data: RestIndex; headers: Headers }>.
// Заголовки нужны для пагинации: WP отдаёт X-WP-TotalPages именно в них.
// Generic function: <T> is the response type we expect.
// restRequest<RestIndex>("/") returns Promise<{ data: RestIndex; headers: Headers }>.
// Headers are needed for pagination: WP sends X-WP-TotalPages in them.
async function restRequest<T>(
  path: string,
): Promise<{ data: T; headers: Headers }> {
  const res = await wpFetch(`${WP_URL}/wp-json${path}`, {
    headers: authHeaders(),
  });
  if (!res.ok) {
    throw new WpRequestError(`WP REST ${res.status} ${res.statusText}`, {
      api: "rest",
      endpoint: `/wp-json${path}`,
      status: res.status,
    });
  }
  return { data: (await res.json()) as T, headers: res.headers };
}

/**
 * POST с JSON-телом. В отличие от restRequest, при ошибке берём message из тела WP:
 * для формы комментария это готовый текст для посетителя («Duplicate comment detected…»).
 *
 * POST with a JSON body. Unlike restRequest, on error we take the message from the WP body:
 * for the comment form it's ready-made text for the visitor ("Duplicate comment detected…").
 */
async function restPost<T>(path: string, body: unknown): Promise<T> {
  const res = await wpFetch(`${WP_URL}/wp-json${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => null)) as
    | (T & { message?: string })
    | null;
  // WP_Error иногда приходит со статусом 200 — признак ошибки тогда только поле code.
  // WP_Error sometimes comes with status 200 — then only the code field signals an error.
  if (!res.ok || !json || "code" in json) {
    throw new WpRequestError(
      stripTags(json?.message ?? "") || `WP REST ${res.status} ${res.statusText}`,
      { api: "rest", endpoint: `/wp-json${path}`, status: res.ok ? 400 : res.status },
    );
  }
  return json;
}

async function restGet<T>(path: string): Promise<T> {
  return (await restRequest<T>(path)).data;
}

export const restSource: WpSource = {
  name: "rest",

  async getSiteSettings() {
    const data = await restGet<RestIndex>(
      "/?_fields=name,description,url,site_icon_url,timezone_string,gmt_offset,date_format,time_format,start_of_week,locale",
    );
    return {
      title: decodeEntities(data.name),
      description: decodeEntities(data.description),
      url: data.url,
      // `|| null`: пустую строку "" превращаем в null — единый формат с GraphQL.
      // `|| null`: turn an empty string "" into null — a single format with GraphQL.
      iconUrl: data.site_icon_url || null,
      dateFormat: data.date_format || DEFAULT_DATE_FORMAT,
      timeFormat: data.time_format || DEFAULT_TIME_FORMAT,
      timeZone: wpTimeZone(data.timezone_string, data.gmt_offset),
      locale: wpLocaleToBcp47(data.locale),
      startOfWeek: data.start_of_week ?? 1,
    };
  },

  async getThemeOptions() {
    const data = await restGet<HeadlessOptionsResponse>("/headless/v1/options");
    return { footerCopyright: data.footer_copyright_text.trim() || null };
  },

  async getReadingSettings() {
    const r = await restGet<HeadlessReadingResponse>(
      "/headless/v1/settings/reading",
    );
    return {
      showOnFront: r.show_on_front === "page" ? "page" : "posts",
      // 0 в WP значит «не выбрано» — в нашем домене это null.
      // 0 in WP means "not selected" — in our domain that's null.
      pageOnFront: r.page_on_front || null,
      pageForPosts: r.page_for_posts || null,
      postsPerPage: r.posts_per_page,
      blogPublic: r.blog_public,
    };
  },

  async getPosts({ page, perPage, filter }) {
    // Поиск — как нативный ?s=: записи И страницы, по релевантности. / Search — like native ?s=: posts AND pages, by relevance.
    if (filter.kind === "search") return searchContent(filter.query, page, perPage);
    // URLSearchParams — сборка query-строки, как add_query_arg() в WP.
    // URLSearchParams builds a query string, like add_query_arg() in WP.
    const qs = new URLSearchParams({
      page: String(page),
      per_page: String(perPage),
      _fields: SUMMARY_FIELDS,
      // wp:term — рубрики и метки записи прямо в ответе (без отдельных запросов на каждую).
      // wp:term — the post's categories and tags right in the response (no separate request per term).
      _embed: "wp:featuredmedia,wp:term",
      ...filterParams(filter),
    });
    try {
      const { data, headers } = await restRequest<RestPost[]>(
        `/wp/v2/posts?${qs}`,
      );
      const totalPages = Number(headers.get("X-WP-TotalPages") ?? "1");
      return {
        posts: data.map(toPostSummary),
        page,
        totalPages,
        hasNextPage: page < totalPages,
      };
    } catch (err) {
      // Номер страницы больше, чем есть: WP отвечает 400 rest_post_invalid_page_number.
      // Для нас это не ошибка API, а «пустая страница» → дальше будет 404.
      // Page number beyond the last: WP responds 400 rest_post_invalid_page_number.
      // For us it's not an API error but an "empty page" → it'll become a 404 later.
      if (err instanceof WpRequestError && err.status === 400 && page > 1) {
        return { posts: [], page, totalPages: 0, hasNextPage: false };
      }
      throw err;
    }
  },

  async getPage(by) {
    // Через коллекцию, а не /pages/{id}: нет страницы → пустой массив, а не 404-исключение.
    // Via the collection, not /pages/{id}: no page → an empty array, not a 404 exception.
    const qs =
      "id" in by
        ? `include=${by.id}`
        : `slug=${encodeURIComponent(lastSegment(by.path))}`;
    const found = await restGet<RestSingular[]>(
      `/wp/v2/pages?${qs}&_fields=${SINGULAR_FIELDS}&_embed=wp:featuredmedia`,
    );
    // `"id" in by` — сужение типа (narrowing): в ветке else TS знает, что by — { path }.
    // `"id" in by` is type narrowing: in the else branch TS knows by is { path }.
    const page = "id" in by ? found[0] : pickByPath(found, by.path, WP_URL);
    if (!page) return null;
    return { ...toSingular(page), image: featuredImage(page) } satisfies WpPage;
  },

  async getPost(path) {
    const found = await restGet<RestSingular[]>(
      `/wp/v2/posts?slug=${encodeURIComponent(lastSegment(path))}&_fields=${SINGULAR_FIELDS}&_embed=wp:featuredmedia,wp:term`,
    );
    const post = pickByPath(found, path, WP_URL);
    if (!post) return null;
    return {
      ...toSingular(post),
      categories: embeddedTerms(post, "category"),
      tags: embeddedTerms(post, "post_tag"),
      date: post.date,
      image: featuredImage(post),
      format: toPostFormat(post.format),
      protected: Boolean(post.content.protected),
    } satisfies WpPost;
  },

  async resolvePath(path) {
    const q = `slug=${encodeURIComponent(lastSegment(path))}&_fields=id,link`;
    // Оба запроса параллельно; приоритет у страницы — как в WP.
    // Both requests in parallel (Promise.all); the page wins — as in WP.
    const [pages, posts] = await Promise.all([
      restGet<{ id: number; link: string }[]>(`/wp/v2/pages?${q}`),
      // У записей нет иерархии: путь из нескольких сегментов — точно не запись
      // (для /%postname%/; для структур с датой сравнение по link всё равно сработает).
      // Posts have no hierarchy: a multi-segment path is definitely not a post
      // (for /%postname%/; for date-based structures the link comparison still works).
      // Disable Blog удаляет маршрут /wp/v2/posts (404) — это «записей нет», а не сбой WP.
      // Disable Blog removes the /wp/v2/posts route (404) — that means "no posts", not a WP failure.
      restGet<{ id: number; link: string }[]>(`/wp/v2/posts?${q}`).catch((err: unknown) => {
        if (err instanceof WpRequestError && err.status === 404) return [];
        throw err;
      }),
    ]);
    const page = pickByPath(pages, path, WP_URL);
    if (page)
      return {
        type: "page",
        id: page.id,
        path: toHref(page.link, WP_URL).href,
      };
    const post = pickByPath(posts, path, WP_URL);
    if (post)
      return {
        type: "post",
        id: post.id,
        path: toHref(post.link, WP_URL).href,
      };
    return null;
  },

  async getTerms(taxonomy) {
    const endpoint = taxonomy === "category" ? "categories" : "tags";
    // Рубрики — по имени (как wp_list_categories), метки — популярные первыми (как облако).
    // Categories — by name (like wp_list_categories), tags — most popular first (like the cloud).
    const order = taxonomy === "category" ? "orderby=name&order=asc" : "orderby=count&order=desc";
    const terms = await restGet<RestTermRef[]>(
      `/wp/v2/${endpoint}?hide_empty=true&per_page=100&${order}&_fields=id,name,link,count,parent`,
    );
    return terms.map((t) => ({
      id: t.id,
      name: decodeEntities(t.name),
      href: toHref(t.link, WP_URL).href,
      count: t.count ?? 0,
      parentId: t.parent ?? 0,
    }));
  },

  async getComments(postId, page) {
    let t: RestCommentThread;
    try {
      t = await restGet<RestCommentThread>(
        `/headless/v1/comments/${postId}?cpage=${page}`,
      );
    } catch (err) {
      // 404 — записи нет: это не ошибка загрузки, а «пусто».
      // 404 — no post: not a loading error, just "empty".
      if (err instanceof WpRequestError && err.status === 404) return null;
      throw err;
    }
    return toCommentThread(t);
  },

  async submitComment(input) {
    return restPost<{ id: number; approved: boolean }>("/headless/v1/comments", {
      post: input.postId,
      parent: input.parentId,
      author: input.author,
      email: input.email,
      url: input.url,
      content: input.content,
      author_ip: input.authorIp,
      user_agent: input.userAgent,
      rating: input.rating ?? 0,
    });
  },

  async postsPageExists(page, perPage, filter) {
    // per_page=perPage, только id; X-WP-TotalPages скажет, сколько страниц всего.
    // per_page=perPage, ids only; X-WP-TotalPages tells how many pages there are.
    const qs = new URLSearchParams({
      per_page: String(perPage),
      _fields: "id",
      ...filterParams(filter),
    });
    const { headers } = await restRequest<unknown[]>(`/wp/v2/posts?${qs}`);
    return page <= Number(headers.get("X-WP-TotalPages") ?? "1");
  },

  async getTerm(taxonomy, path) {
    const endpoint = taxonomy === "category" ? "categories" : "tags";
    const found = await restGet<RestTerm[]>(
      `/wp/v2/${endpoint}?slug=${encodeURIComponent(lastSegment(path))}&_fields=id,name,slug,description,link,count,yoast_head_json`,
    );
    // Сравниваем с полным путём: "category/parent/child".
    // Compare with the full path: "category/parent/child".
    const term = pickTermByPath(found, path, WP_URL);
    if (!term) return null;
    const termPath = toHref(term.link, WP_URL).href;
    return {
      id: term.id,
      taxonomy,
      name: decodeEntities(term.name),
      slug: term.slug,
      description: term.description,
      path: termPath,
      count: term.count,
      seo: toSeo(term.yoast_head_json, termPath),
    } satisfies WpTerm;
  },

  // /wp/v2/users для не-админа отдаёт только авторов с опубликованными записями — как и нужно архиву.
  // /wp/v2/users for a non-admin returns only authors with published posts — exactly what the archive needs.
  async getAuthor(slug) {
    const found = await restGet<RestUser[]>(
      `/wp/v2/users?slug=${encodeURIComponent(slug)}&_fields=id,name,slug,description,link,avatar_urls,yoast_head_json`,
    );
    const u = found[0];
    if (!u) return null;
    const path = toHref(u.link, WP_URL).href;
    return {
      id: u.id,
      name: decodeEntities(u.name),
      slug: u.slug,
      description: u.description,
      avatar: u.avatar_urls?.["96"] ?? null,
      path,
      seo: toSeo(u.yoast_head_json, path),
    } satisfies WpAuthor;
  },

  // Ядро WP (/wp/v2/menu-items) отдаёт меню только тем, у кого есть edit_theme_options,
  // поэтому берём из своего эндпоинта (плагин dk-headless) — достаточно любого вошедшего пользователя.
  // И теперь это ОДИН запрос, как в GraphQL.
  // Core WP (/wp/v2/menu-items) only returns menus to users with edit_theme_options,
  // so we use our own endpoint (dk-headless plugin) — any logged-in user is enough.
  // And now it's ONE request, like in GraphQL.
  async getMenu(location: MenuLocation) {
    const { items } = await restGet<HeadlessMenuResponse>(
      `/headless/v1/menus/${location}`,
    );

    return buildMenuTree(
      items.map((item) => ({
        id: item.id,
        parentId: item.parent,
        order: item.order,
        label: decodeEntities(item.title),
        url: item.url,
        target: item.target,
      })),
      WP_URL,
    );
  },
};

function toPostSummary(p: RestPost): PostSummary {
  return {
    id: p.id,
    slug: p.slug,
    sticky: Boolean(p.sticky),
    ...toTitles(p.title.rendered),
    ...toExcerpt(
      // Нет отрывка (страница) — автоотрывок из контента. / No excerpt (a page) — an auto excerpt from content.
      localizeLinks(p.excerpt?.rendered || autoExcerpt(p.content.rendered), WP_URL),
      localizeLinks(stripThemeOnlyBlocks(p.content.rendered), WP_URL),
    ),
    date: p.date,
    href: toHref(p.link, WP_URL).href,
    image: featuredImage(p),
    // wp:term — массив массивов: [рубрики, метки, …] по таксономиям.
    // wp:term is an array of arrays: [categories, tags, …] per taxonomy.
    categories: embeddedTerms(p, "category"),
    tags: embeddedTerms(p, "post_tag"),
    ...formatPreview(toPostFormat(p.format), p.content.rendered, WP_URL),
  };
}

const SUMMARY_FIELDS =
  "id,slug,date,link,title,excerpt,content,format,sticky,_links.wp:featuredmedia,_links.wp:term,_embedded";

/**
 * Поиск как в WP (WP_Query с s=): по всем публичным типам (записи + страницы), сортировка по релевантности
 * (сначала совпадения в заголовке). /wp/v2/search отдаёт id в нужном порядке и total, а полные данные
 * берём пачкой из /posts и /pages с include=… — два запроса вместо одного на каждый результат.
 *
 * Search like in WP (WP_Query with s=): across all public types (posts + pages), ordered by relevance
 * (title matches first). /wp/v2/search returns ids in the right order plus totals; full data comes in bulk
 * from /posts and /pages with include=… — two requests instead of one per result.
 */
async function searchContent(query: string, page: number, perPage: number): Promise<PostList> {
  const qs = new URLSearchParams({
    search: query,
    type: "post",
    // any — все публичные типы, доступные для поиска: записи, страницы, товары WooCommerce.
    // any — every public searchable type: posts, pages, WooCommerce products.
    subtype: "any",
    page: String(page),
    per_page: String(perPage),
    _fields: "id,subtype",
  });
  let hits: { id: number; subtype: string }[];
  let totalPages: number;
  try {
    // headless/v1/search — тот же формат, что /wp/v2/search, но через Relevanssi, если он стоит
    // (на REST-запросах ядра Relevanssi отключается сам). Плагина нет — поиск ядра.
    // headless/v1/search — the same format as /wp/v2/search, but through Relevanssi when installed
    // (Relevanssi switches itself off on core REST requests). No plugin — core search.
    const { data, headers } = await restRequest<{ id: number; subtype: string }[]>(`/headless/v1/search?${qs}`).catch(
      (err: unknown) => {
        if (err instanceof WpRequestError && err.status === 404) {
          return restRequest<{ id: number; subtype: string }[]>(`/wp/v2/search?${qs}`);
        }
        throw err;
      },
    );
    hits = data;
    totalPages = Number(headers.get("X-WP-TotalPages") ?? "1");
  } catch (err) {
    if (err instanceof WpRequestError && err.status === 400 && page > 1) {
      return { posts: [], page, totalPages: 0, hasNextPage: false };
    }
    throw err;
  }
  const ids = (type: string) => hits.filter((h) => h.subtype === type).map((h) => h.id);
  // Тип записи → REST-маршрут. Неизвестные типы (свои CPT без REST) просто пропускаем.
  // Post type → REST route. Unknown types (custom CPTs without REST) are just skipped.
  const load = (endpoint: string, list: number[]) =>
    list.length
      ? restGet<RestPost[]>(
          `/wp/v2/${endpoint}?include=${list.join(",")}&per_page=${list.length}&_fields=${SUMMARY_FIELDS}&_embed=wp:featuredmedia,wp:term`,
        )
      : Promise.resolve([] as RestPost[]);
  const [posts, pages, products] = await Promise.all([
    load("posts", ids("post")),
    load("pages", ids("page")),
    load("product", ids("product")),
  ]);
  const byId = new Map([...posts, ...pages, ...products].map((p) => [p.id, p]));
  return {
    // Порядок — как в ответе /search (релевантность). / Order as in the /search response (relevance).
    posts: hits.flatMap((h) => {
      const p = byId.get(h.id);
      return p ? [toPostSummary(p)] : [];
    }),
    page,
    totalPages,
    hasNextPage: page < totalPages,
  };
}

function embeddedTerms(p: RestEmbedded, taxonomy: string) {
  return (p._embedded?.["wp:term"] ?? [])
    .flat()
    .filter((t) => t.taxonomy === taxonomy)
    .map((t) => ({ id: t.id, name: decodeEntities(t.name), href: toHref(t.link, WP_URL).href }));
}

function featuredImage(item: RestEmbedded): WpImage | null {
  const media = item._embedded?.["wp:featuredmedia"]?.[0];
  if (!media?.source_url) return null;
  return {
    url: media.source_url,
    alt: media.alt_text ?? "",
    width: media.media_details?.width ?? null,
    height: media.media_details?.height ?? null,
  };
}

/** Общие поля страницы и записи. / Fields shared by pages and posts. */
function toSingular(item: RestSingular) {
  const path = toHref(item.link, WP_URL).href;
  return {
    id: item.id,
    slug: item.slug,
    path,
    ...toTitles(item.title.rendered),
    // Ссылки на свои записи — на фронт, а не на WP-хост. / Links to our own posts → the frontend, not the WP host.
    content: localizeLinks(stripThemeOnlyBlocks(item.content.rendered), WP_URL),
    seo: toSeo(item.yoast_head_json, path),
    sections: toSections(item.headless_sections),
  };
}

/** yoast_head_json → наш SeoMeta. / yoast_head_json → our SeoMeta. */
function toSeo(y: YoastHeadJson | null | undefined, path: string): SeoMeta {
  const og = y?.og_image?.[0];
  return buildSeoMeta(
    y && {
      title: y.title,
      description: y.description,
      canonical: y.canonical,
      noindex: y.robots?.index === "noindex",
      nofollow: y.robots?.follow === "nofollow",
      ogTitle: y.og_title,
      ogDescription: y.og_description,
      ogType: y.og_type,
      ogImage: og ? { url: og.url, width: og.width, height: og.height } : null,
      twitterTitle: y.twitter_title,
      twitterDescription: y.twitter_description,
      twitterImage: y.twitter_image,
      twitterCard: y.twitter_card,
      twitterSite: y.twitter_site,
      siteName: y.og_site_name,
      locale: y.og_locale,
      publishedTime: y.article_published_time,
      modifiedTime: y.article_modified_time,
      author: y.author,
      // REST отдаёт schema объектом — сериализуем. / REST returns schema as an object — serialize it.
      schema: y.schema ? JSON.stringify(y.schema) : null,
    },
    path,
  );
}

/**
 * PostFilter → параметры REST. Как аргументы WP_Query: categories=ID, tags=ID, search=…
 * switch по полю kind — TS в каждой ветке знает точный тип filter (discriminated union).
 *
 * PostFilter → REST params. Like WP_Query args: categories=ID, tags=ID, search=…
 * A switch on the kind field — in each branch TS knows the exact filter type (discriminated union).
 */
function filterParams(filter: PostFilter): Record<string, string> {
  switch (filter.kind) {
    case "all":
      return {};
    case "sticky":
      return { sticky: "true" };
    case "category":
      return { categories: String(filter.id) };
    case "post_tag":
      return { tags: String(filter.id) };
    case "search":
      return { search: filter.query };
    case "author":
      return { author: String(filter.id) };
    case "date":
      // WP_Query date_query через REST: ?after=…&before=… (границы не включаются).
      // WP_Query date_query via REST: ?after=…&before=… (exclusive bounds).
      return dateArchiveRange(filter);
  }
}

/** snake_case из REST → наш доменный тип. / snake_case from REST → our domain type. */
function toCommentThread(t: RestCommentThread): CommentThread {
  const s = t.settings;
  return {
    open: t.open,
    count: t.count,
    page: t.page,
    totalPages: t.total_pages,
    settings: {
      requireNameEmail: s.require_name_email,
      registration: s.registration,
      threaded: s.threaded,
      maxDepth: s.max_depth,
      showAvatars: s.show_avatars,
      cookiesOptIn: s.cookies_opt_in,
      loginUrl: s.login_url,
      reviewRatingEnabled: s.review_rating_enabled ?? false,
      reviewRatingRequired: s.review_rating_required ?? false,
      reviewVerifiedOnly: s.review_verified_only ?? false,
    },
    comments: t.comments.map((c) => ({
      id: c.id,
      parentId: c.parent,
      depth: c.depth,
      author: decodeEntities(c.author),
      authorUrl: c.author_url,
      date: c.date,
      content: c.content,
      avatar: c.avatar,
    })),
  };
}

/**
 * SEO от Yoast для любого типа записи по slug (например, товара WooCommerce: postType "product").
 * Через REST в обоих режимах: WooGraphQL не установлен, а товары в WP REST есть (show_in_rest).
 *
 * Yoast SEO for any post type by slug (e.g. a WooCommerce product: postType "product").
 * Via REST in both modes: WooGraphQL isn't installed, but products are in WP REST (show_in_rest).
 */
/**
 * Контент записи с паролем — как post_password_required() + the_content() после ввода пароля.
 * REST принимает ?password=…; неверный пароль → WP отвечает 403 → null.
 * Без кэша: это данные конкретного посетителя.
 *
 * Content of a password-protected post — like post_password_required() + the_content() after entering the password.
 * REST accepts ?password=…; a wrong password → WP responds 403 → null.
 * Not cached: this is per-visitor data.
 */
export async function fetchProtectedContent(id: number, password: string): Promise<string | null> {
  try {
    const post = await restGet<{ content: { rendered: string } }>(
      `/wp/v2/posts/${id}?password=${encodeURIComponent(password)}&_fields=content`,
    );
    return localizeLinks(stripThemeOnlyBlocks(post.content.rendered), WP_URL);
  } catch (err) {
    if (err instanceof WpRequestError && (err.status === 403 || err.status === 401)) return null;
    throw err;
  }
}

export async function fetchYoastSeo(postType: string, slug: string, path: string): Promise<SeoMeta> {
  const found = await restGet<{ yoast_head_json?: YoastHeadJson | null }[]>(
    `/wp/v2/${postType}?slug=${encodeURIComponent(slug)}&_fields=yoast_head_json`,
  );
  return toSeo(found[0]?.yoast_head_json, path);
}

// ── Свои типы записей и таксономии (CPT) ─────────────────────
// ── Custom post types and taxonomies (CPT) ───────────────────
// Всегда через REST (в обоих режимах WP_API): у каждого CPT своё имя типа в GraphQL, а REST-маршрут
// /wp/v2/{rest_base} одинаков для всех — как WooCommerce идёт через Store API.
// Always over REST (in both WP_API modes): every CPT has its own GraphQL type name, while the REST route
// /wp/v2/{rest_base} is the same for all — like WooCommerce goes through the Store API.

/** Запись CPT по пути (иерархичные — по полному пути). / A CPT item by path (hierarchical ones by the full path). */
export async function fetchContentItem(restBase: string, path: string): Promise<WpPost | null> {
  const found = await restGet<RestSingular[]>(
    `/wp/v2/${encodeURIComponent(restBase)}?slug=${encodeURIComponent(lastSegment(path))}&_fields=${SINGULAR_FIELDS}&_embed=wp:featuredmedia,wp:term`,
  );
  // Запасной вариант «первый с таким slug» — только для пути из одного сегмента (на случай «некрасивых» ссылок).
  // Для вложенного пути он открывал /work/что-угодно/brand-refresh как 200 — дубли страниц; теперь это 404.
  // The "first with this slug" fallback — only for a one-segment path (in case of "ugly" links).
  // For a nested path it served /work/anything/brand-refresh as a 200 — duplicate pages; now it's a 404.
  const single = path.split("/").filter(Boolean).length === 1;
  const item = pickTermByPath(found, path, WP_URL) ?? (single ? found[0] : undefined);
  if (!item) return null;
  const terms = (item._embedded?.["wp:term"] ?? []).flat();
  return {
    ...toSingular(item),
    date: item.date,
    image: featuredImage(item),
    format: "standard",
    protected: Boolean(item.content.protected),
    // Термины своих таксономий — в «рубриках». / Custom taxonomy terms go to "categories".
    categories: terms.map((t) => ({ id: t.id, name: decodeEntities(t.name), href: toHref(t.link, WP_URL).href })),
    tags: [],
  } satisfies WpPost;
}

/** Лента CPT (архив типа или термина). / A CPT feed (type or term archive). */
export async function fetchContentList(
  restBase: string,
  page: number,
  perPage: number,
  term?: { restBase: string; id: number },
): Promise<PostList> {
  const qs = new URLSearchParams({
    page: String(page),
    per_page: String(perPage),
    _fields: SUMMARY_FIELDS,
    _embed: "wp:featuredmedia,wp:term",
    ...(term && { [term.restBase]: String(term.id) }),
  });
  try {
    const { data, headers } = await restRequest<RestPost[]>(`/wp/v2/${encodeURIComponent(restBase)}?${qs}`);
    const totalPages = Number(headers.get("X-WP-TotalPages") ?? "1");
    return { posts: data.map(toPostSummary), page, totalPages, hasNextPage: page < totalPages };
  } catch (err) {
    // Страница за пределами — WP отвечает 400 (rest_post_invalid_page_number). / Past the last page — WP answers 400.
    if (err instanceof WpRequestError && err.status === 400 && page > 1) {
      return { posts: [], page, totalPages: 0, hasNextPage: false };
    }
    throw err;
  }
}

/** Термин своей таксономии по пути. / A custom taxonomy term by path. */
export async function fetchCustomTerm(
  restBase: string,
  path: string,
): Promise<{ id: number; name: string; description: string; path: string; count: number; seo: SeoMeta } | null> {
  const found = await restGet<RestTerm[]>(
    `/wp/v2/${encodeURIComponent(restBase)}?slug=${encodeURIComponent(lastSegment(path))}&_fields=id,name,slug,description,link,count,yoast_head_json`,
  );
  const term = pickTermByPath(found, path, WP_URL);
  if (!term) return null;
  const termPath = toHref(term.link, WP_URL).href;
  return {
    id: term.id,
    name: decodeEntities(term.name),
    description: term.description,
    path: termPath,
    count: term.count,
    seo: toSeo(term.yoast_head_json, termPath),
  };
}
