/**
 * «Сырые» типы ответов WPGraphQL. Мапятся в доменные типы в index.ts.
 *
 * "Raw" WPGraphQL response types. Mapped to domain types in index.ts.
 */
import type { CommentThread } from "../types";

// Алиас parentId: parent — переименовываем поле прямо в запросе,
// ответ сразу совпадает с доменным типом CommentThread.
// The parentId: parent alias renames the field right in the query,
// so the response matches the CommentThread domain type directly.
export interface CommentsData {
  headlessComments: CommentThread | null;
}

export interface SubmitCommentData {
  headlessSubmitComment: { id: number; approved: boolean };
}


export interface SiteSettingsData {
  generalSettings: {
    title: string | null;
    description: string | null;
    url: string | null;
    siteIconUrl: string | null;
    dateFormat: string | null;
    timeFormat: string | null;
    startOfWeek: number | null;
    /** WPGraphQL: wp_timezone_string() — город или "+00:00". / A city or "+00:00". */
    timezone: string | null;
    /** Поля плагина dk-headless. / Fields from the dk-headless plugin. */
    gmtOffset?: number | null;
    siteLocale?: string | null;
  };
}


export interface ThemeOptionsData {
  headlessOptions: { footerCopyrightText: string | null } | null;
}


export interface ReadingSettingsData {
  readingSettings: {
    showOnFront: string | null;
    pageOnFront: number | null;
    pageForPosts: number | null;
    postsPerPage: number | null;
    blogPublic: boolean | null;
  };
}


export interface PostsCountData {
  posts: {
    nodes: { databaseId: number }[];
    pageInfo: { endCursor: string | null; hasNextPage: boolean };
  };
}

export interface PostsCursorData {
  posts: { pageInfo: { endCursor: string | null; hasNextPage: boolean } };
}


export interface ImageNode {
  sourceUrl: string | null;
  altText: string | null;
  mediaDetails: { width: number | null; height: number | null } | null;
}

export type FeaturedImage = { node: ImageNode | null } | null;

export interface TermRefNode {
  databaseId: number;
  name: string | null;
  link: string | null;
}

export interface TermListData {
  terms: {
    nodes: (TermRefNode & { count: number | null; parentDatabaseId?: number | null })[];
  };
}

export interface PostsData {
  posts: {
    pageInfo: { hasNextPage: boolean };
    nodes: {
      databaseId: number;
      slug: string | null;
      date: string | null;
      link: string | null;
      title: string | null;
      excerpt: string | null;
      content: string | null;
      postFormats: { nodes: { slug: string }[] } | null;
      isSticky?: boolean | null;
      featuredImage: FeaturedImage;
      categories: { nodes: TermRefNode[] } | null;
      tags: { nodes: TermRefNode[] } | null;
    }[];
  };
}


export interface YoastSeo {
  title: string | null;
  metaDesc: string | null;
  canonical: string | null;
  metaRobotsNoindex: string | null;
  metaRobotsNofollow: string | null;
  opengraphTitle: string | null;
  opengraphDescription: string | null;
  opengraphType: string | null;
  opengraphImage: ImageNode | null;
  twitterTitle: string | null;
  twitterDescription: string | null;
  twitterImage: { sourceUrl: string | null } | null;
  twitterCardType: string | null;
  twitterSite: string | null;
  opengraphSiteName: string | null;
  opengraphLocale: string | null;
  opengraphPublishedTime: string | null;
  opengraphModifiedTime: string | null;
  opengraphAuthor: string | null;
  schema: { raw: string | null } | null;
}

export interface SingularNode {
  databaseId: number;
  slug: string | null;
  date: string | null;
  link: string;
  title: string | null;
  content: string | null;
  featuredImage: FeaturedImage;
  hasPassword?: boolean | null;
  seo: YoastSeo | null;
  /** Автор (у записей; у страниц тоже есть, но Yoast выводит его только для статей). / Author (posts; pages have one too, but Yoast prints it only for articles). */
  author?: { node: { name: string | null } | null } | null;
  categories?: { nodes: TermRefNode[] } | null;
  tags?: { nodes: TermRefNode[] } | null;
  /** JSON секций ACF Flexible Content. / ACF Flexible Content sections JSON. */
  headlessSections?: string | null;
  /** Формат — термин скрытой таксономии post_format ("post-format-video"); у страниц нет. / Format is a term of the hidden post_format taxonomy ("post-format-video"); pages don't have it. */
  postFormats?: { nodes: { slug: string }[] } | null;
}

export interface ResolvePathData {
  page: { nodes: { databaseId: number; link: string }[] };
  post: { nodes: { databaseId: number; link: string }[] };
}

export type CursorVars = { first: number; where: PostWhere };


export interface UserNode {
  databaseId: number;
  name: string | null;
  slug: string | null;
  uri: string;
  description: string | null;
  avatar: { url: string | null } | null;
  seo: Partial<YoastSeo> | null;
}

export interface TermNode {
  databaseId: number;
  name: string | null;
  slug: string | null;
  description: string | null;
  link: string;
  count: number | null;
  seo: YoastSeo | null;
}

/** Аргументы where для posts — как WP_Query: categoryId / tagId / search. / where args for posts — like WP_Query: categoryId / tagId / search. */
export type PostWhere = {
  categoryId?: number;
  tagId?: string;
  search?: string;
  // WPGraphQL: where: { dateQuery: { year, month, day } } — как date_query в WP_Query.
  // WPGraphQL: where: { dateQuery: { year, month, day } } — like date_query in WP_Query.
  dateQuery?: { year: number; month?: number; day?: number };
  author?: number;
  isSticky?: boolean;
  contentTypes?: ("POST" | "PAGE")[];
} | null;

export interface MenuData {
  menuItems: {
    nodes: {
      databaseId: number;
      parentDatabaseId: number;
      order: number;
      label: string | null;
      url: string | null;
      target: string | null;
    }[];
  };
}
