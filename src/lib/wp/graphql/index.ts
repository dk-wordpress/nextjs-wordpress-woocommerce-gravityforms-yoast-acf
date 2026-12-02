import "server-only";

import { DEFAULT_DATE_FORMAT, DEFAULT_TIME_FORMAT, wpLocaleToBcp47, wpTimeZone } from "../wp-date";
/**
 * Реализация WpSource поверх WPGraphQL: запросы (queries.ts) + приведение ответов к доменным типам.
 *
 * WpSource implementation over WPGraphQL: queries (queries.ts) + mapping responses to domain types.
 */

import { buildSeoMeta } from "../seo-mapper";
import { toSections } from "../sections";
import {
  WP_URL,
  authHeaders,
} from "../config";
import { WpRequestError } from "../errors";
import type {
  MenuLocation,
  PostFilter,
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
  lastSegment,
  pickByPath,
  pickTermByPath,
  formatPreview,
  autoExcerpt,
  localizeLinks,
  stripThemeOnlyBlocks,
  toHref,
  toExcerpt,
  toPostFormat,
  toTitles,
} from "../utils";
import type {
  CommentsData,
  SubmitCommentData,
  SiteSettingsData,
  ThemeOptionsData,
  ReadingSettingsData,
  PostsCountData,
  PostsCursorData,
  ImageNode,
  FeaturedImage,
  TermRefNode,
  TermListData,
  PostsData,
  YoastSeo,
  SingularNode,
  ResolvePathData,
  CursorVars,
  UserNode,
  TermNode,
  PostWhere,
  MenuData,
} from "./raw-types";
import {
  COMMENTS_QUERY,
  SUBMIT_COMMENT_MUTATION,
  SITE_SETTINGS_QUERY,
  THEME_OPTIONS_QUERY,
  READING_SETTINGS_QUERY,
  POSTS_CURSOR_QUERY,
  POSTS_COUNT_QUERY,
  POSTS_TOTAL_QUERY,
  STICKY_IDS_QUERY,
  POSTS_QUERY,
  SEARCH_QUERY,
  toSearchQuery,
  SEARCH_CURSOR_QUERY,
  SEARCH_COUNT_QUERY,
  CATEGORY_LIST_QUERY,
  TAG_LIST_QUERY,
  PAGE_BY_ID_QUERY,
  PAGES_BY_SLUG_QUERY,
  POSTS_BY_SLUG_QUERY,
  RESOLVE_PATH_QUERY,
  CATEGORIES_BY_SLUG_QUERY,
  TAGS_BY_SLUG_QUERY,
  AUTHOR_QUERY,
  MENU_QUERY,
} from "./queries";
import { wpFetch } from "@/lib/wp/http";

// ── Общая функция запроса к WPGraphQL ────────────────────────
// TData — форма поля `data` в ответе. TVars — переменные запроса.
// ── Shared WPGraphQL request function ────────────────────────
// TData is the shape of the response's `data` field. TVars are the query variables.
async function gql<
  TData,
  TVars extends Record<string, unknown> = Record<string, never>,
>(query: string, variables?: TVars): Promise<TData> {
  const res = await wpFetch(`${WP_URL}/graphql`, {
    api: "graphql",
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({ query, variables }),
  });

  if (!res.ok) {
    throw new WpRequestError(`WPGraphQL HTTP ${res.status} ${res.statusText}`, {
      api: "graphql",
      endpoint: "/graphql",
      status: res.status,
    });
  }

  // Особенность GraphQL: ошибки часто приходят со статусом 200 в поле `errors`.
  // A GraphQL quirk: errors often come with status 200 in the `errors` field.
  const json = (await res.json()) as {
    data?: TData;
    errors?: { message: string }[];
  };
  if (json.errors?.length) {
    throw new WpRequestError(
      `WPGraphQL: ${json.errors.map((e) => e.message).join("; ")}`,
      {
        api: "graphql",
        endpoint: "/graphql",
        status: res.status,
      },
    );
  }
  if (!json.data) {
    throw new WpRequestError("WPGraphQL: empty response", {
      api: "graphql",
      endpoint: "/graphql",
    });
  }
  return json.data;
}

// ── Запросы и типы их ответов ────────────────────────────────
// ── Queries and their response types ────────────────────────

/**
 * Сколько всего записей. Плагин dk-headless добавляет pageInfo.total (found_posts из WP_Query) —
 * один лёгкий запрос. Без плагина в WPGraphQL total нет: тогда считаем, листая id по 100 штук.
 *
 * Total number of posts. The dk-headless plugin adds pageInfo.total (found_posts from WP_Query) —
 * one light request. Without the plugin WPGraphQL has no total: then we count by paging ids 100 at a time.
 */
/** Закреплённые записи (sticky_posts) — один лёгкий запрос. / Sticky posts — one light query. */
async function stickyIds(): Promise<Set<number>> {
  const data = await gql<{ posts: { nodes: { databaseId: number }[] } }, Record<string, never>>(STICKY_IDS_QUERY, {});
  return new Set(data.posts.nodes.map((n) => n.databaseId));
}

async function countPosts(where: ReturnType<typeof toWhere>): Promise<number> {
  try {
    const query = where?.contentTypes ? toSearchQuery(POSTS_TOTAL_QUERY) : POSTS_TOTAL_QUERY;
    const data = await gql<{ posts: { pageInfo: { total?: number | null } } }, { where: ReturnType<typeof toWhere> }>(
      query,
      { where },
    );
    if (typeof data.posts.pageInfo.total === "number") return data.posts.pageInfo.total;
  } catch {
    // Поля total нет (плагин выключен) — считаем по старинке. / No total field (plugin off) — count the old way.
  }
  return countByCursor(where);
}

async function countByCursor(where: ReturnType<typeof toWhere>): Promise<number> {
  const query = where?.contentTypes ? SEARCH_COUNT_QUERY : POSTS_COUNT_QUERY;
  let total = 0;
  let after: string | null = null;
  for (;;) {
    const { posts }: PostsCountData = await gql<
      PostsCountData,
      { after: string | null; where: ReturnType<typeof toWhere> }
    >(query, { after, where });
    total += posts.nodes.length;
    if (!posts.pageInfo.hasNextPage) return total;
    after = posts.pageInfo.endCursor;
  }
}

function toTermLinks(conn: { nodes: TermRefNode[] } | null) {
  return (conn?.nodes ?? []).map((t) => ({
    id: t.databaseId,
    name: t.name ?? "",
    href: toHref(t.link, WP_URL).href,
  }));
}


function toWhere(filter: PostFilter): PostWhere {
  switch (filter.kind) {
    case "all":
      return null;
    case "sticky":
      // WPGraphQL 2.x: фильтр называется isSticky (в 1.x был onlySticky). / WPGraphQL 2.x: isSticky (1.x had onlySticky).
      return { isSticky: true };
    case "category":
      return { categoryId: filter.id };
    case "post_tag":
      // В схеме WPGraphQL tagId — строка (String), а categoryId — Int. Привет, история API.
      // In the WPGraphQL schema tagId is a String while categoryId is an Int. Hello, API history.
      return { tagId: String(filter.id) };
    case "search":
      // Как нативный ?s=: записи и страницы (запрос идёт в contentNodes, см. SEARCH_QUERY).
      // Like native ?s=: posts and pages (the query goes to contentNodes, see SEARCH_QUERY).
      return { search: filter.query, contentTypes: ["POST", "PAGE"] };
    case "author":
      return { author: filter.id };
    case "date":
      return { dateQuery: { year: filter.year, month: filter.month, day: filter.day } };
  }
}

export const graphqlSource: WpSource = {
  name: "graphql",

  async getSiteSettings() {
    const { generalSettings: s } =
      await gql<SiteSettingsData>(SITE_SETTINGS_QUERY);
    return {
      title: s.title ?? "",
      description: s.description ?? "",
      url: s.url ?? WP_URL,
      iconUrl: s.siteIconUrl || null,
      dateFormat: s.dateFormat || DEFAULT_DATE_FORMAT,
      timeFormat: s.timeFormat || DEFAULT_TIME_FORMAT,
      timeZone: wpTimeZone(s.timezone, s.gmtOffset),
      locale: wpLocaleToBcp47(s.siteLocale),
      startOfWeek: s.startOfWeek ?? 1,
    };
  },

  async getThemeOptions() {
    const data = await gql<ThemeOptionsData>(THEME_OPTIONS_QUERY);
    // ?. — optional chaining: если любое звено null, результат undefined, без падения (как ?-> в PHP 8).
    // ?. is optional chaining: if any link is null, the result is undefined, no crash (like PHP 8's ?->).
    const html = data.headlessOptions?.footerCopyrightText?.trim();
    return { footerCopyright: html || null };
  },

  async getTerms(taxonomy) {
    const { terms } = await gql<TermListData>(
      taxonomy === "category" ? CATEGORY_LIST_QUERY : TAG_LIST_QUERY,
    );
    return terms.nodes.map((t) => ({
      id: t.databaseId,
      name: t.name ?? "",
      href: toHref(t.link, WP_URL).href,
      count: t.count ?? 0,
      parentId: t.parentDatabaseId ?? 0,
    }));
  },

  async getComments(postId, page) {
    const data = await gql<CommentsData, { postId: number; page: number }>(
      COMMENTS_QUERY,
      { postId, page },
    );
    return data.headlessComments;
  },

  async submitComment(input) {
    try {
      const data = await gql<SubmitCommentData, { input: Record<string, unknown> }>(
        SUBMIT_COMMENT_MUTATION,
        {
          input: {
            post: input.postId,
            parent: input.parentId,
            author: input.author,
            email: input.email,
            url: input.url,
            content: input.content,
            authorIp: input.authorIp,
            userAgent: input.userAgent,
            rating: input.rating ?? 0,
          },
        },
      );
      return data.headlessSubmitComment;
    } catch (err) {
      // gql() добавляет префикс «WPGraphQL: » — посетителю нужен только текст WP.
      // gql() adds the "WPGraphQL: " prefix — the visitor only needs the WP text.
      if (err instanceof WpRequestError) {
        throw new WpRequestError(err.message.replace(/^WPGraphQL: /, ""), {
          api: "graphql",
          endpoint: "/graphql",
          status: 400,
        });
      }
      throw err;
    }
  },

  async getReadingSettings() {
    const { readingSettings: r } = await gql<ReadingSettingsData>(
      READING_SETTINGS_QUERY,
    );
    return {
      showOnFront: r.showOnFront === "page" ? "page" : "posts",
      pageOnFront: r.pageOnFront || null,
      pageForPosts: r.pageForPosts || null,
      postsPerPage: r.postsPerPage ?? 10,
      // ?? true: поле не пришло — считаем сайт открытым (как дефолт WP).
      // ?? true: field missing — treat the site as public (WP default).
      blogPublic: r.blogPublic ?? true,
    };
  },

  async getPosts({ page, perPage, filter }) {
    const where = toWhere(filter);
    const search = filter.kind === "search";
    // Подсчёт идёт параллельно с загрузкой страницы — не удлиняет ответ.
    // Counting runs in parallel with loading the page — it doesn't lengthen the response.
    const totalPromise = countPosts(where);
    const stickyPromise = stickyIds();
    stickyPromise.catch(() => {});
    // Если загрузка страницы упадёт раньше, ошибка подсчёта не должна стать «unhandled rejection».
    // If loading the page fails first, the counting error must not become an "unhandled rejection".
    totalPromise.catch(() => {});
    let after: string | null = null;
    if (page > 1) {
      const { posts: prev } = await gql<PostsCursorData, CursorVars>(
        search ? SEARCH_CURSOR_QUERY : POSTS_CURSOR_QUERY,
        {
          first: (page - 1) * perPage,
          where,
        },
      );
      // Предыдущие страницы уже исчерпали записи → запрошенной страницы нет.
      // The previous pages already used up all posts → the requested page doesn't exist.
      if (!prev.pageInfo.hasNextPage) {
        const total = await totalPromise;
        return { posts: [], page, totalPages: Math.ceil(total / perPage), hasNextPage: false };
      }
      after = prev.pageInfo.endCursor;
    }

    const { posts } = await gql<
      PostsData,
      CursorVars & { after: string | null }
    >(search ? SEARCH_QUERY : POSTS_QUERY, {
      first: perPage,
      after,
      where,
    });

    const sticky = await stickyPromise.catch(() => new Set<number>());
    return {
      posts: posts.nodes.map((n): PostSummary => ({
        id: n.databaseId,
        slug: n.slug ?? "",
        sticky: sticky.has(n.databaseId),
        ...toTitles(n.title),
        ...toExcerpt(
          // У страницы нет отрывка — автоотрывок из контента. / A page has no excerpt — an auto excerpt from content.
          localizeLinks(n.excerpt || autoExcerpt(n.content ?? ""), WP_URL),
          localizeLinks(stripThemeOnlyBlocks(n.content ?? ""), WP_URL),
        ),
        date: n.date ?? "",
        href: toHref(n.link, WP_URL).href,
        image: toImage(n.featuredImage),
        categories: toTermLinks(n.categories),
        tags: toTermLinks(n.tags),
        ...formatPreview(toPostFormat(n.postFormats?.nodes[0]?.slug), n.content ?? "", WP_URL),
      })),
      page,
      totalPages: Math.ceil((await totalPromise) / perPage),
      hasNextPage: posts.pageInfo.hasNextPage,
    };
  },

  async getPage(by) {
    let node: SingularNode | undefined;
    if ("id" in by) {
      const data = await gql<{ page: SingularNode | null }, { id: string }>(
        PAGE_BY_ID_QUERY,
        {
          id: String(by.id),
        },
      );
      node = data.page ?? undefined;
    } else {
      const data = await gql<
        { pages: { nodes: SingularNode[] } },
        { slug: string }
      >(PAGES_BY_SLUG_QUERY, { slug: lastSegment(by.path) });
      node = pickByPath(data.pages.nodes, by.path, WP_URL);
    }
    return node ? (toSingular(node) satisfies WpPage) : null;
  },

  async getPost(path) {
    const data = await gql<
      { posts: { nodes: SingularNode[] } },
      { slug: string }
    >(POSTS_BY_SLUG_QUERY, { slug: lastSegment(path) });
    const node = pickByPath(data.posts.nodes, path, WP_URL);
    return node
      ? ({
          ...toSingular(node),
          categories: toTermLinks(node.categories ?? null),
          tags: toTermLinks(node.tags ?? null),
          date: node.date ?? "",
          format: toPostFormat(node.postFormats?.nodes[0]?.slug),
          protected: Boolean(node.hasPassword),
        } satisfies WpPost)
      : null;
  },

  async resolvePath(path) {
    const data = await gql<ResolvePathData, { slug: string }>(
      RESOLVE_PATH_QUERY,
      {
        slug: lastSegment(path),
      },
    );
    const page = pickByPath(data.page.nodes, path, WP_URL);
    if (page)
      return {
        type: "page",
        id: page.databaseId,
        path: toHref(page.link, WP_URL).href,
      };
    const post = pickByPath(data.post.nodes, path, WP_URL);
    if (post)
      return {
        type: "post",
        id: post.databaseId,
        path: toHref(post.link, WP_URL).href,
      };
    return null;
  },

  async postsPageExists(page, perPage, filter) {
    if (page === 1) return true;
    // Тот же трюк с курсором, что в getPosts: есть ли записи после (page-1)*perPage.
    // Same cursor trick as in getPosts: are there posts after (page-1)*perPage.
    const { posts } = await gql<PostsCursorData, CursorVars>(
      POSTS_CURSOR_QUERY,
      {
        first: (page - 1) * perPage,
        where: toWhere(filter),
      },
    );
    return posts.pageInfo.hasNextPage;
  },

  async getTerm(taxonomy, path) {
    const query =
      taxonomy === "category" ? CATEGORIES_BY_SLUG_QUERY : TAGS_BY_SLUG_QUERY;
    const data = await gql<{ terms: { nodes: TermNode[] } }, { slug: string }>(
      query,
      {
        slug: lastSegment(path),
      },
    );
    const node = pickTermByPath(data.terms.nodes, path, WP_URL);
    if (!node) return null;
    const termPath = toHref(node.link, WP_URL).href;
    return {
      id: node.databaseId,
      taxonomy,
      name: node.name ?? "",
      slug: node.slug ?? "",
      description: node.description ?? "",
      path: termPath,
      count: node.count ?? 0,
      seo: toSeo(node.seo, termPath),
    } satisfies WpTerm;
  },

  // user(id: slug, idType: SLUG) — как get_user_by( 'slug', … ). / Like get_user_by( 'slug', … ).
  async getAuthor(slug) {
    const data = await gql<{ user: UserNode | null }, { slug: string }>(AUTHOR_QUERY, { slug });
    const u = data.user;
    if (!u) return null;
    const path = toHref(u.uri, WP_URL).href;
    return {
      id: u.databaseId,
      name: u.name ?? slug,
      slug: u.slug ?? slug,
      description: u.description ?? "",
      avatar: u.avatar?.url ?? null,
      path,
      // У SEOUser нет части полей PostTypeSEO (тип OG, даты) — toSeo подставит null.
      // SEOUser lacks some PostTypeSEO fields (OG type, dates) — toSeo falls back to null.
      seo: toSeo(u.seo as YoastSeo | null, path),
    } satisfies WpAuthor;
  },

  // GraphQL: один запрос сразу по локации. В схеме локации — enum в UPPER_CASE.
  // GraphQL: one request straight by location. In the schema locations are an UPPER_CASE enum.
  async getMenu(location: MenuLocation) {
    const data = await gql<MenuData, { location: string }>(MENU_QUERY, {
      location: location.toUpperCase(),
    });

    return buildMenuTree(
      data.menuItems.nodes.map((node) => ({
        id: node.databaseId,
        parentId: node.parentDatabaseId,
        order: node.order,
        label: node.label ?? "",
        url: node.url,
        target: node.target,
      })),
      WP_URL,
    );
  },
};

function toImage(featured: FeaturedImage): WpImage | null {
  return fromImageNode(featured?.node ?? null);
}

function fromImageNode(node: ImageNode | null): WpImage | null {
  if (!node?.sourceUrl) return null;
  return {
    url: node.sourceUrl,
    alt: node.altText ?? "",
    width: node.mediaDetails?.width ?? null,
    height: node.mediaDetails?.height ?? null,
  };
}

/** Общие поля страницы и записи. / Fields shared by pages and posts. */
function toSingular(n: SingularNode) {
  const path = toHref(n.link, WP_URL).href;
  return {
    id: n.databaseId,
    slug: n.slug ?? "",
    path,
    ...toTitles(n.title),
    // Ссылки на свои записи — на фронт, а не на WP-хост. / Links to our own posts → the frontend, not the WP host.
    content: localizeLinks(stripThemeOnlyBlocks(n.content ?? ""), WP_URL),
    image: toImage(n.featuredImage),
    seo: toSeo(n.seo, path, n.seo?.opengraphType === "article" ? (n.author?.node?.name ?? null) : null),
    sections: toSections(n.headlessSections),
  };
}

/** seo от WPGraphQL for Yoast SEO → наш SeoMeta. Пустые строки → null. / seo from WPGraphQL for Yoast SEO → our SeoMeta. Empty strings → null. */
function toSeo(y: YoastSeo | null, path: string, author: string | null = null): SeoMeta {
  return buildSeoMeta(
    y && {
      title: y.title,
      description: y.metaDesc,
      canonical: y.canonical,
      noindex: y.metaRobotsNoindex === "noindex",
      nofollow: y.metaRobotsNofollow === "nofollow",
      ogTitle: y.opengraphTitle,
      ogDescription: y.opengraphDescription,
      ogType: y.opengraphType,
      ogImage: fromImageNode(y.opengraphImage ?? null),
      twitterTitle: y.twitterTitle,
      twitterDescription: y.twitterDescription,
      twitterImage: y.twitterImage?.sourceUrl,
      twitterCard: y.twitterCardType,
      twitterSite: y.twitterSite,
      siteName: y.opengraphSiteName,
      locale: y.opengraphLocale,
      publishedTime: y.opengraphPublishedTime,
      modifiedTime: y.opengraphModifiedTime,
      // opengraphAuthor у Yoast — ссылка на профиль Facebook, а meta author — имя автора записи.
      // Yoast's opengraphAuthor is a Facebook profile URL, while meta author is the post author's name.
      author,
      // GraphQL отдаёт schema уже строкой. / GraphQL returns schema already as a string.
      schema: y.schema?.raw,
    },
    path,
  );
}
