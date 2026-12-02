import type { Metadata } from "next";
import { Suspense } from "react";

import { SearchForm } from "@/components/site/search-form";
import { PostList } from "@/components/wp/post-list";
import { getPosts } from "@/lib/wp";
import { PageFallback } from "@/components/site/loading-fallback";

/**
 * /search?s=запрос&page=2 — аналог search.php.
 * В WP поиск живёт на /?s=…; Proxy перенаправляет такие ссылки сюда.
 *
 * searchParams — данные запроса (request-time): заранее их не знать, поэтому
 * страница динамическая, а чтение searchParams — внутри <Suspense>.
 * Сами результаты кэшируются через getPosts ('use cache', ключ — текст запроса).
 *
 * /search?s=query&page=2 — the equivalent of search.php.
 * In WP search lives at /?s=…; the Proxy redirects such links here.
 *
 * searchParams are request-time data: they can't be known in advance, so
 * the page is dynamic, and searchParams are read inside <Suspense>.
 * The results themselves are cached via getPosts ('use cache', keyed by the query text).
 */

type SearchParams = PageProps<"/search">["searchParams"];

/** ?s=foo&s=bar → "foo"; пробелы по краям убираем. / trim surrounding whitespace. */
function readQuery(sp: Awaited<SearchParams>): { query: string; page: number } {
  const raw = Array.isArray(sp.s) ? sp.s[0] : sp.s;
  const pageRaw = Array.isArray(sp.page) ? sp.page[0] : sp.page;
  const page = Number(pageRaw);
  return {
    query: (raw ?? "").trim().slice(0, 100),
    page: Number.isInteger(page) && page > 1 ? page : 1,
  };
}

export async function generateMetadata(
  props: PageProps<"/search">,
): Promise<Metadata> {
  const { query } = readQuery(await props.searchParams);
  return {
    title: query ? `Search results for “${query}”` : "Search",
    // Как Yoast: страницы результатов поиска не индексируем.
    // Like Yoast: don't index search results pages.
    robots: { index: false, follow: true },
  };
}

export default function SearchPage(props: PageProps<"/search">) {
  return (
    <Suspense fallback={<PageFallback variant="list" />}>
      <SearchResults searchParams={props.searchParams} />
    </Suspense>
  );
}

async function SearchResults({ searchParams }: { searchParams: SearchParams }) {
  const { query, page } = readQuery(await searchParams);

  if (!query) {
    return (
      // Контейнер — как у хедера (выравнивание по левому краю), узкая только сама форма.
      // The container matches the header (left-aligned), only the form itself is narrow.
      <div className="container mx-auto grid gap-4 px-4 py-8">
        <h1 className="text-3xl font-bold tracking-tight">Search</h1>
        <SearchForm size="lg" autoFocus className="max-w-xl" />
      </div>
    );
  }

  const result = await getPosts(page, { kind: "search", query });
  // encodeURIComponent — экранирование для URL, как urlencode() в PHP.
  // encodeURIComponent — URL escaping, like urlencode() in PHP.
  const hrefFor = (n: number) =>
    `/search?s=${encodeURIComponent(query)}${n > 1 ? `&page=${n}` : ""}`;

  return (
    <>
      <div className="container mx-auto px-4 pt-8">
        <SearchForm size="lg" defaultValue={query} className="max-w-xl" />
      </div>
      <PostList
        result={result}
        hrefFor={hrefFor}
        eyebrow="Search results"
        title={`“${query}”`}
        emptyText="Nothing found. Please try again with some different keywords."
      />
    </>
  );
}
