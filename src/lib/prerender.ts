import "server-only";

import { MENUS } from "@/config/menus";
import { getMenu, getPage, getPosts, getRouting, getTerms } from "@/lib/wp";
import type { MenuItem, Taxonomy } from "@/lib/wp/types";
import { getProducts } from "@/lib/woo";
import { EMPTY_FILTERS } from "@/lib/woo/filters";
import { segmentsOf } from "@/lib/routing/route-check";
import { pageNumbers } from "@/lib/route-params";

/**
 * Списки URL для generateStaticParams: что собрать при `next build`.
 *
 * Раньше собирались только первая страница записей и по одному архиву — остальное рендерилось при первом
 * заходе (ISR с fallback: blocking). На Vercel каждый деплой начинает кэш с нуля, поэтому после деплоя
 * первый посетитель каждой такой страницы ждал полную сборку с походами в WP (замер: /page/3 — 10,8 с),
 * а если WP в этот момент тормозил — получал 500. Теперь при сборке прогреваем всё, что можно перечислить:
 * все записи, страницы ленты, рубрики, метки, товары и страницы каталога. Аналогия с WP: «прогрев»
 * page cache по карте сайта после очистки.
 *
 * Пределы (MAX_TERMS, MAX_LIST_PAGES в route-params) — чтобы большой сайт не превратил сборку в часы: хвост соберётся по первому заходу, как раньше.
 * Ошибка WP при сборке → пустой список: маршрут всё равно получит запасной вариант, сборка не падает.
 *
 * URL lists for generateStaticParams: what to build during `next build`.
 *
 * Before, only the first page of posts and one archive each were built — everything else rendered on the first
 * visit (ISR with fallback: blocking). On Vercel every deploy starts the cache from scratch, so after a deploy
 * the first visitor of each such page waited for a full build hitting WP (measured: /page/3 — 10.8 s),
 * and if WP was slow at that moment, they got a 500. Now the build warms everything that can be listed:
 * all posts, feed pages, categories, tags, products and catalog pages. WP analogy: warming the page cache
 * from the sitemap after a purge.
 *
 * Limits (MAX_TERMS, MAX_LIST_PAGES in route-params) keep a big site from turning the build into hours: the tail is built on first visit, as before.
 * A WP error during the build → an empty list: the route still gets its fallback entry, the build doesn't fail.
 */

/** Терминов одной таксономии. / Terms of one taxonomy. */
const MAX_TERMS = 300;

/**
 * Обойти все страницы списка — по очереди, а не Promise.all: десятки параллельных запросов
 * при сборке WP Engine встречает ответом 503.
 *
 * Walk every page of a list — one after another, not Promise.all: WP Engine answers dozens
 * of parallel requests during the build with a 503.
 */
async function allPages<T>(load: (n: number) => Promise<{ items: T[]; totalPages: number }>): Promise<T[]> {
  const first = await load(1);
  const items = [...first.items];
  for (const { n } of pageNumbers(first.totalPages)) items.push(...(await load(Number(n))).items);
  return items;
}

/** Пути всех записей: [["hello-world"], ["2026", "01", "post"]…]. / Paths of all posts. */
export async function postPaths(): Promise<string[][]> {
  const hrefs = await allPages(async (n) => {
    const { data } = await getPosts(n);
    return { items: data.posts.map((p) => p.href), totalPages: data.totalPages };
  });
  return [...new Set(hrefs)].map((href) => href.split("/").filter(Boolean)).filter((s) => s.length > 0);
}

/** Страницы ленты /page/2…/page/N. / Feed pages /page/2…/page/N. */
export async function blogPageParams(): Promise<{ n: string }[]> {
  const { data } = await getPosts(1);
  return pageNumbers(data.totalPages);
}

/**
 * Архивы рубрик/меток: путь термина без базы ("/blog/category/a/b" → ["a", "b"]).
 * Пустые термины пропускаем — их архив всё равно 404.
 *
 * Category/tag archives: the term path without the base ("/blog/category/a/b" → ["a", "b"]).
 * Empty terms are skipped — their archive is a 404 anyway.
 */
export async function termPaths(taxonomy: Taxonomy): Promise<string[][]> {
  const [routing, { data: terms }] = await Promise.all([getRouting(), getTerms(taxonomy)]);
  const base = segmentsOf(taxonomy === "category" ? routing.category : routing.tag);
  return terms
    .filter((t) => t.count > 0)
    .slice(0, MAX_TERMS)
    .map((t) => t.href.split("/").filter(Boolean))
    .map((segments) => {
      const at = segments.findIndex((_, i) => base.every((part, j) => segments[i + j] === part));
      return at === -1 ? [] : segments.slice(at + base.length);
    })
    .filter((s) => s.length > 0);
}

/** Слаги всех товаров. / Slugs of all products. */
export async function productSlugs(): Promise<string[]> {
  return allPages(async (n) => {
    const { data } = await getProducts(EMPTY_FILTERS, n);
    return { items: data.products.map((p) => p.slug), totalPages: data.totalPages };
  });
}

/** Страницы каталога /shop/page/2…/shop/page/N. / Catalog pages. */
export async function shopPageParams(): Promise<{ n: string }[]> {
  const { data } = await getProducts(EMPTY_FILTERS, 1);
  return pageNumbers(data.totalPages);
}

/**
 * Страницы WP из меню (шапка, футер): списка всех страниц у фронта нет, а из меню — самые посещаемые.
 * Берём только то, что действительно страница WP (getPage — тот же кэш, что при рендере), иначе
 * catch-all попробовал бы собрать /shop, /category/… и прочие адреса со своими маршрутами.
 *
 * WP pages from the menus (header, footer): the frontend has no list of all pages, and menu ones get the most visits.
 * Only what really is a WP page (getPage — the same cache as at render), otherwise the catch-all
 * would try to build /shop, /category/… and other URLs that have their own routes.
 */
export async function menuPagePaths(): Promise<string[][]> {
  const locations = [...new Set(Object.values(MENUS).filter((l) => l !== null))];
  const menus = await Promise.all(locations.map((l) => getMenu(l)));
  const flat = (items: MenuItem[]): MenuItem[] => items.flatMap((i) => [i, ...flat(i.children)]);
  const paths = [
    ...new Set(
      menus
        .flatMap((m) => flat(m.data))
        .filter((i) => !i.external && i.href.startsWith("/"))
        .map((i) => i.href.split(/[?#]/)[0].replace(/\/+$/, ""))
        .filter((href) => href !== ""),
    ),
  ];
  const checked = await Promise.all(
    paths.map(async (href) => {
      const { data: page } = await getPage({ path: href.slice(1) });
      return page && page.path.replace(/\/+$/, "") === href ? href : null;
    }),
  );
  return checked.filter((h) => h !== null).map((h) => h.split("/").filter(Boolean));
}
