import { notFound } from "next/navigation";

import type { Taxonomy } from "@/lib/wp/types";

/**
 * Номер страницы из URL: "2" → 2. Мусор вроде "abc", "0", "02" → 404.
 * Отдельный модуль, а не export из page.tsx: файлы роутов Next
 * разрешает экспортировать только свои «служебные» имена (default, generateMetadata…).
 *
 * Page number from the URL: "2" → 2. Junk like "abc", "0", "02" → 404.
 * A separate module rather than an export from page.tsx: Next only allows route files
 * to export their own "reserved" names (default, generateMetadata…).
 * notFound() throws internally (return type `never`) — like wp_die() with a 404, code below it won't run.
 */
export function parsePageNumber(raw: string): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1 || String(n) !== raw) notFound();
  return n;
}

/**
 * generateStaticParams для архивов рубрик/меток. С Cache Components нужен хотя бы
 * один вариант, чтобы Next собрал «каркас» маршрута; конкретные архивы
 * соберутся при первом заходе и попадут в кэш (ISR). "uncategorized" есть в любом WP.
 *
 * generateStaticParams for category/tag archives. With Cache Components at least
 * one variant is required so Next can build the route "shell"; specific archives
 * are built on first visit and cached (ISR). "uncategorized" exists in every WP.
 */
export function getTermParams(taxonomy: Taxonomy): { path: string[] }[] {
  return [{ path: [taxonomy === "category" ? "uncategorized" : "sample-tag"] }];
}

/** ["blog-2","page","3"] → { base: "blog-2", n: 3 }; иначе null. / otherwise null. */
export function parsePaged(segments: string[]): { base: string; n: number } | null {
  if (segments.length < 3 || segments.at(-2) !== "page") return null;
  return {
    base: segments.slice(0, -2).join("/"),
    n: parsePageNumber(segments.at(-1)!),
  };
}

/**
 * Многостраничная запись (<!--nextpage-->): ["blog","post","2"] → { base: "blog/post", n: 2 }.
 * В WP это /post/2/ (query var `page`, wp_link_pages). Номер — последний сегмент из цифр.
 *
 * Multi-page post (<!--nextpage-->): ["blog","post","2"] → { base: "blog/post", n: 2 }.
 * In WP this is /post/2/ (query var `page`, wp_link_pages). The number is the last all-digit segment.
 */
export function parsePostPage(segments: string[]): { base: string; n: number } | null {
  const last = segments.at(-1)!;
  if (segments.length < 2 || !/^\d+$/.test(last)) return null;
  return { base: segments.slice(0, -1).join("/"), n: Number(last) };
}

/** Сколько страниц ленты/каталога собирать при билде (по 10–12 записей — до ~500–600). / Feed/catalog pages built at build time. */
export const MAX_LIST_PAGES = 50;

/**
 * Номера 2..totalPages для generateStaticParams (первая страница — свой маршрут), не больше MAX_LIST_PAGES.
 * Page numbers 2..totalPages for generateStaticParams (page 1 has its own route), at most MAX_LIST_PAGES.
 */
export function pageNumbers(totalPages: number): { n: string }[] {
  const last = Math.min(totalPages, MAX_LIST_PAGES);
  return Array.from({ length: Math.max(0, last - 1) }, (_, i) => ({ n: String(i + 2) }));
}
