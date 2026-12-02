import "server-only";

import type { RedirectRule } from "@/lib/routing/redirects";

import { AUTHOR_BASE, DATE_BASE, TAXONOMY_BASE, WP_URL, authHeaders } from "./config";
import { fetchPluginMeta } from "./contract";
import { wpFetch } from "./http";
import type { Taxonomy } from "./types";

/**
 * Базы URL из «Настройки → Постоянные ссылки» (и WooCommerce → «База товара»), как их видит WordPress:
 * рубрики "blog/category" или свой префикс "topics", метки, авторы, архивы дат, товары.
 * Берём из плагина (headless/v1/meta) — фронт подстраивается сам, менять код при смене настроек не нужно.
 * Константы config.ts — только запасной вариант, пока WP недоступен.
 *
 * URL bases from "Settings → Permalinks" (and WooCommerce → "Product base"), as WordPress sees them:
 * categories "blog/category" or a custom base "topics", tags, authors, date archives, products.
 * Taken from the plugin (headless/v1/meta) — the frontend adapts by itself, no code changes when settings change.
 * The config.ts constants are only a fallback while WP is unreachable.
 */
/** Свой тип записей (CPT UI, register_post_type). / A custom post type. */
export interface ContentTypeInfo {
  name: string;
  label: string;
  singular: string;
  restBase: string;
  /** Префикс адресов записей: "work" → /work/brand-refresh. / Item URL prefix. */
  slug: string;
  /** Адрес архива ("work") или null — архива нет (has_archive = false). / Archive URL or null. */
  archive: string | null;
  hierarchical: boolean;
}

/** Своя таксономия. / A custom taxonomy. */
export interface CustomTaxonomyInfo {
  name: string;
  label: string;
  restBase: string;
  slug: string;
  /** Типы записей таксономии. / The taxonomy's post types. */
  types: string[];
  hierarchical: boolean;
}

export interface Routing {
  category: string;
  tag: string;
  author: string;
  date: string;
  product: string;
  /** Начало структуры записей: "blog" для /blog/%postname%/, "" — записи в корне. / The post structure's static start. */
  posts: string;
  types: ContentTypeInfo[];
  taxonomies: CustomTaxonomyInfo[];
  /** false — включён плагин Disable Blog: блог (записи, архивы) отключён. / false — the Disable Blog plugin is on. */
  blog: boolean;
}

export const DEFAULT_ROUTING: Routing = {
  category: TAXONOMY_BASE.category,
  tag: TAXONOMY_BASE.post_tag,
  author: AUTHOR_BASE,
  date: DATE_BASE,
  product: "product",
  posts: DATE_BASE,
  types: [],
  taxonomies: [],
  blog: true,
};

export function taxonomyBase(routing: Routing, taxonomy: Taxonomy): string {
  return taxonomy === "category" ? routing.category : routing.tag;
}

export async function fetchRouting(): Promise<Routing> {
  const { routing } = await fetchPluginMeta();
  const clean = (v: unknown, fallback: string) => (typeof v === "string" ? v.replace(/^\/+|\/+$/g, "") : fallback);
  return {
    category: clean(routing.category, DEFAULT_ROUTING.category),
    tag: clean(routing.tag, DEFAULT_ROUTING.tag),
    author: clean(routing.author, DEFAULT_ROUTING.author),
    date: clean(routing.date, DEFAULT_ROUTING.date),
    product: clean(routing.product, DEFAULT_ROUTING.product),
    posts: clean(routing.posts, DEFAULT_ROUTING.posts),
    types: Array.isArray(routing.types) ? routing.types : [],
    taxonomies: Array.isArray(routing.taxonomies) ? routing.taxonomies : [],
    blog: routing.blog !== false,
  };
}

/** Правила Redirection; модуль выключен или плагина нет — пустой список. / Redirection rules; module off or plugin missing — an empty list. */
export async function fetchRedirects(): Promise<RedirectRule[]> {
  const res = await wpFetch(`${WP_URL}/wp-json/headless/v1/redirects`, { headers: authHeaders(), timeoutMs: 3_000 });
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`redirects: WP REST ${res.status}`);
  return (await res.json()) as RedirectRule[];
}
