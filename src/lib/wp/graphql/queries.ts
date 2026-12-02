/**
 * Тексты запросов WPGraphQL. Отдельно от кода — как SQL-запросы, вынесенные из PHP-класса.
 *
 * WPGraphQL query strings. Kept apart from code — like SQL queries moved out of a PHP class.
 */
// Комментарии — поля из плагин dk-headless (модуль Comments) (camelCase уже на стороне WP).
// Comments — fields from the dk-headless plugin (Comments module) (already camelCase on the WP side).
export const COMMENTS_QUERY = /* GraphQL */ `
  query Comments($postId: Int!, $page: Int) {
    headlessComments(postId: $postId, page: $page) {
      open
      count
      page
      totalPages
      settings {
        requireNameEmail
        registration
        threaded
        maxDepth
        showAvatars
        cookiesOptIn
        loginUrl
        reviewRatingEnabled
        reviewRatingRequired
        reviewVerifiedOnly
      }
      comments {
        id
        parentId: parent
        depth
        author
        authorUrl
        date
        content
        avatar
      }
    }
  }
`;


export const SUBMIT_COMMENT_MUTATION = /* GraphQL */ `
  mutation SubmitComment($input: HeadlessSubmitCommentInput!) {
    headlessSubmitComment(input: $input) {
      id
      approved
    }
  }
`;
// Просим ровно те поля, которые нужны, — одним запросом.
// We ask for exactly the fields we need — in one request (no over-fetching like REST).

export const SITE_SETTINGS_QUERY = /* GraphQL */ `
  query SiteSettings {
    generalSettings {
      title
      description
      url
      siteIconUrl
      dateFormat
      timeFormat
      startOfWeek
      timezone
      gmtOffset
      siteLocale
    }
  }
`;
// Опции темы (ACF options page) — поле нашего плагина (модуль AcfOptions), те же данные, что в REST.
// Раньше брали themeOptions из «WPGraphQL for ACF»: без того плагина запрос падал целиком.
// Theme options (ACF options page) — our plugin's field (AcfOptions module), the same data as REST.
// We used to read themeOptions from "WPGraphQL for ACF": without that plugin the whole query failed.
export const THEME_OPTIONS_QUERY = /* GraphQL */ `
  query ThemeOptions {
    headlessOptions {
      footerCopyrightText
    }
  }
`;
// blogPublic добавляет наш плагин dk-headless (модуль Reading) — в ядре WPGraphQL его нет.
// blogPublic is added by our dk-headless plugin (Reading module) — core WPGraphQL doesn't have it.
export const READING_SETTINGS_QUERY = /* GraphQL */ `
  query ReadingSettings {
    readingSettings {
      showOnFront
      pageOnFront
      pageForPosts
      postsPerPage
      blogPublic
    }
  }
`;
// ── Пагинация в GraphQL ──────────────────────────────────────
// WPGraphQL использует курсоры (after: "курсор"), а не номера страниц.
// Чтобы открыть страницу N, сначала узнаём курсор конца страницы N-1
// (лёгкий запрос — только pageInfo), затем берём perPage записей после него.
// Ограничение: WPGraphQL отдаёт максимум 100 узлов за запрос
// (фильтр graphql_connection_max_query_amount), т.е. так дойдём до ~100 записей вглубь.
// ── Pagination in GraphQL ──────────────────────────────────────
// WPGraphQL uses cursors (after: "cursor"), not page numbers.
// To open page N, we first get the end cursor of page N-1
// (a light query — pageInfo only), then take perPage posts after it.
// Limitation: WPGraphQL returns at most 100 nodes per query
// (graphql_connection_max_query_amount filter), so we can go ~100 posts deep this way.
export const POSTS_CURSOR_QUERY = /* GraphQL */ `
  query PostsCursor($first: Int!, $where: RootQueryToPostConnectionWhereArgs) {
    posts(first: $first, where: $where) {
      pageInfo {
        endCursor
        hasNextPage
      }
    }
  }
`;

// Только id — для подсчёта записей. WPGraphQL отдаёт максимум 100 за запрос.
// IDs only — for counting posts. WPGraphQL returns at most 100 per query.
export const POSTS_COUNT_QUERY = /* GraphQL */ `
  query PostsCount($after: String, $where: RootQueryToPostConnectionWhereArgs) {
    posts(first: 100, after: $after, where: $where) {
      nodes {
        databaseId
      }
      pageInfo {
        endCursor
        hasNextPage
      }
    }
  }
`;

// id закреплённых записей. Поле isSticky у каждой записи не берём: WPGraphQL падает на нём у запароленной
// записи («Internal server error») — и вместе с ней весь список рубрики/метки.
// IDs of sticky posts. We don't ask isSticky per post: WPGraphQL crashes on it for a password-protected
// post ("Internal server error") — taking the whole category/tag list down with it.
export const STICKY_IDS_QUERY = /* GraphQL */ `
  query StickyIds {
    posts(first: 100, where: { isSticky: true }) {
      nodes {
        databaseId
      }
    }
  }
`;

export const POSTS_TOTAL_QUERY = /* GraphQL */ `
  query PostsTotal($where: RootQueryToPostConnectionWhereArgs) {
    posts(first: 1, where: $where) {
      pageInfo {
        total
      }
    }
  }
`;

// Фрагменты — переиспользуемые наборы полей, как функции для запросов.
// Fragments are reusable field sets, like functions for queries.
export const IMAGE_FIELDS = /* GraphQL */ `
  fragment ImageFields on MediaItem {
    sourceUrl
    altText
    mediaDetails {
      width
      height
    }
  }
`;

export const POSTS_QUERY = /* GraphQL */ `
  query Posts(
    $first: Int!
    $after: String
    $where: RootQueryToPostConnectionWhereArgs
  ) {
    posts(first: $first, after: $after, where: $where) {
      pageInfo {
        hasNextPage
      }
      nodes {
        databaseId
        slug
        date
        link
        title
        excerpt
        content
        postFormats {
          nodes {
            slug
          }
        }
        featuredImage {
          node {
            ...ImageFields
          }
        }
        categories {
          nodes {
            databaseId
            name
            link
          }
        }
        tags {
          nodes {
            databaseId
            name
            link
          }
        }
      }
    }
  }
  ${IMAGE_FIELDS}
`;

/**
 * Поиск: тот же запрос, но по contentNodes (все типы контента) — WPGraphQL сортирует результаты
 * по релевантности, как WP_Query с s=. Поля записи — в "... on Post", у страницы — свои.
 * Алиас posts: contentNodes — ответ той же формы, что у POSTS_QUERY, код разбора общий.
 *
 * Search: the same query but over contentNodes (all content types) — WPGraphQL orders results
 * by relevance, like WP_Query with s=. Post fields go in "... on Post", a page has its own.
 * The alias posts: contentNodes keeps the response shape of POSTS_QUERY, so the parsing code is shared.
 */
export const SEARCH_QUERY = /* GraphQL */ `
  query Search($first: Int!, $after: String, $where: RootQueryToContentNodeConnectionWhereArgs) {
    posts: contentNodes(first: $first, after: $after, where: $where) {
      pageInfo {
        hasNextPage
      }
      nodes {
        ... on Post {
          databaseId
          slug
          date
          link
          title
          excerpt
          content
          postFormats {
            nodes {
              slug
            }
          }
          featuredImage {
            node {
              ...ImageFields
            }
          }
          categories {
            nodes {
              databaseId
              name
              link
            }
          }
          tags {
            nodes {
              databaseId
              name
              link
            }
          }
        }
        ... on Page {
          databaseId
          slug
          date
          link
          title
          content
          featuredImage {
            node {
              ...ImageFields
            }
          }
        }
      }
    }
  }
  ${IMAGE_FIELDS}
`;

/** Тот же приём для курсора и подсчёта. / Same trick for the cursor and the count. */
export const toSearchQuery = (q: string) =>
  q.replace("RootQueryToPostConnectionWhereArgs", "RootQueryToContentNodeConnectionWhereArgs").replace("posts(", "posts: contentNodes(");
export const SEARCH_CURSOR_QUERY = toSearchQuery(POSTS_CURSOR_QUERY);
export const SEARCH_COUNT_QUERY = toSearchQuery(POSTS_COUNT_QUERY);
// Рубрики по имени, метки — популярные первыми. Алиас terms: — один разбор для обоих запросов.
// Categories by name, tags most popular first. The terms: alias — one parser for both queries.
export const CATEGORY_LIST_QUERY = /* GraphQL */ `
  query CategoryList {
    terms: categories(first: 100, where: { hideEmpty: true, orderby: NAME }) {
      nodes {
        databaseId
        name
        link
        count
        parentDatabaseId
      }
    }
  }
`;

export const TAG_LIST_QUERY = /* GraphQL */ `
  query TagList {
    terms: tags(first: 100, where: { hideEmpty: true, orderby: COUNT, order: DESC }) {
      nodes {
        databaseId
        name
        link
        count
      }
    }
  }
`;
// Поле seo добавляет плагин WPGraphQL for Yoast SEO.
// The seo field is added by the WPGraphQL for Yoast SEO plugin.
export const SINGULAR_FIELDS = /* GraphQL */ `
  fragment SingularFields on ContentNode {
    databaseId
    slug
    date
    link
    ... on NodeWithTitle {
      title
    }
    ... on NodeWithContentEditor {
      content
    }
    # Имя автора — для meta author (как yoast_head_json.author в REST). / Author name — for meta author (like yoast_head_json.author in REST).
    ... on NodeWithAuthor {
      author {
        node {
          name
        }
      }
    }
    # ACF Flexible Content (плагин dk-headless) — JSON-строкой. / ACF Flexible Content (dk-headless plugin) as a JSON string.
    ... on Page {
      headlessSections
    }
    ... on Post {
      headlessSections
    }
    ... on NodeWithFeaturedImage {
      featuredImage {
        node {
          ...ImageFields
        }
      }
    }
    ... on Post {
      hasPassword
      seo {
        ...SeoFields
      }
      postFormats {
        nodes {
          slug
        }
      }
    }
    ... on Page {
      seo {
        ...SeoFields
      }
    }
  }

  fragment SeoFields on PostTypeSEO {
    title
    metaDesc
    canonical
    metaRobotsNoindex
    metaRobotsNofollow
    opengraphTitle
    opengraphDescription
    opengraphType
    opengraphImage {
      ...ImageFields
    }
    twitterTitle
    twitterDescription
    twitterImage {
      sourceUrl
    }
    twitterCardType
    twitterSite
    opengraphSiteName
    opengraphLocale
    opengraphPublishedTime
    opengraphModifiedTime
    opengraphAuthor
    schema {
      raw
    }
  }
  ${IMAGE_FIELDS}
`;

export const PAGE_BY_ID_QUERY = /* GraphQL */ `
  query PageById($id: ID!) {
    page(id: $id, idType: DATABASE_ID) {
      ...SingularFields
    }
  }
  ${SINGULAR_FIELDS}
`;

// Ищем по slug (post_name) и выбираем совпадающий пермалинк: так одинаково работает
// для любых пермалинков, а дочерние страницы различаются по родителю.
// We search by slug (post_name) and pick the matching permalink: this works the same
// for any permalink structure, and child pages differ by parent.
export const PAGES_BY_SLUG_QUERY = /* GraphQL */ `
  query PagesBySlug($slug: String!) {
    pages(where: { name: $slug }, first: 20) {
      nodes {
        ...SingularFields
      }
    }
  }
  ${SINGULAR_FIELDS}
`;

export const POSTS_BY_SLUG_QUERY = /* GraphQL */ `
  query PostsBySlug($slug: String!) {
    posts(where: { name: $slug }, first: 20) {
      nodes {
        ...SingularFields
        categories(first: 100) {
          nodes {
            databaseId
            name
            link
          }
        }
        tags(first: 100) {
          nodes {
            databaseId
            name
            link
          }
        }
      }
    }
  }
  ${SINGULAR_FIELDS}
`;

// Алиасы (page: / post:) — два поиска в ОДНОМ запросе, только id и link.
// Aliases (page: / post:) — two lookups in ONE query, id and link only.
export const RESOLVE_PATH_QUERY = /* GraphQL */ `
  query ResolvePath($slug: String!) {
    page: pages(where: { name: $slug }, first: 20) {
      nodes {
        databaseId
        link
      }
    }
    post: posts(where: { name: $slug }, first: 20) {
      nodes {
        databaseId
        link
      }
    }
  }
`;
// ── Рубрики и метки ──────────────────────────────────────────
// Алиас terms: — одно имя поля для обоих запросов, один тип ответа.
// SEO у терминов — тип TaxonomySEO (у записей — PostTypeSEO), поля те же.
// ── Categories and tags ──────────────────────────────────────────
// The terms: alias — one field name for both queries, one response type.
// Term SEO is the TaxonomySEO type (posts use PostTypeSEO), same fields.
export const TERM_FIELDS = /* GraphQL */ `
  fragment TermFields on TermNode {
    databaseId
    name
    slug
    description
    link
    count
  }

  fragment TaxonomySeoFields on TaxonomySEO {
    title
    metaDesc
    canonical
    metaRobotsNoindex
    metaRobotsNofollow
    opengraphTitle
    opengraphDescription
    opengraphType
    opengraphImage {
      ...ImageFields
    }
    twitterTitle
    twitterDescription
    twitterImage {
      sourceUrl
    }
    twitterCardType
    twitterSite
    opengraphSiteName
    opengraphLocale
    opengraphPublishedTime
    opengraphModifiedTime
    opengraphAuthor
    schema {
      raw
    }
  }
  ${IMAGE_FIELDS}
`;

export const CATEGORIES_BY_SLUG_QUERY = /* GraphQL */ `
  query CategoriesBySlug($slug: String!) {
    terms: categories(where: { slug: [$slug] }, first: 20) {
      nodes {
        ...TermFields
        seo {
          ...TaxonomySeoFields
        }
      }
    }
  }
  ${TERM_FIELDS}
`;

export const TAGS_BY_SLUG_QUERY = /* GraphQL */ `
  query TagsBySlug($slug: String!) {
    terms: tags(where: { slug: [$slug] }, first: 20) {
      nodes {
        ...TermFields
        seo {
          ...TaxonomySeoFields
        }
      }
    }
  }
  ${TERM_FIELDS}
`;

export const AUTHOR_QUERY = /* GraphQL */ `
  query AuthorBySlug($slug: ID!) {
    user(id: $slug, idType: SLUG) {
      databaseId
      name
      slug
      uri
      description
      avatar {
        url
      }
      seo {
        title
        metaDesc
        canonical
        metaRobotsNoindex
        metaRobotsNofollow
        opengraphTitle
        opengraphDescription
        opengraphImage {
          ...ImageFields
        }
        twitterTitle
        twitterDescription
        schema {
          raw
        }
      }
    }
  }
  ${IMAGE_FIELDS}
`;

export const MENU_QUERY = /* GraphQL */ `
  query MenuByLocation($location: MenuLocationEnum!) {
    menuItems(where: { location: $location }, first: 100) {
      nodes {
        databaseId
        parentDatabaseId
        order
        label
        url
        target
      }
    }
  }
`;
