import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";

import { PostList, pagedHref } from "@/components/wp/post-list";
import { parsePageNumber } from "@/lib/route-params";
import { getPosts, getReadingSettings, getSiteSettings } from "@/lib/wp";
import { PageFallback } from "@/components/site/loading-fallback";

/**
 * /page/2, /page/3… — пагинация главной, когда на ней «Latest posts».
 * Как в WP: при статической главной таких URL нет → 404.
 *
 * /page/2, /page/3… — home page pagination when it shows "Latest posts".
 * Like in WP: with a static front page these URLs don't exist → 404.
 */

// Пререндерим только /page/2 — остальные страницы соберутся при первом заходе
// и попадут в кэш (ISR). С cacheComponents нужен хотя бы один вариант.
// Prerender only /page/2 — the other pages are built on first visit
// and go into the cache (ISR). With cacheComponents at least one variant is required.
export function generateStaticParams() {
  return [{ n: "2" }];
}

// Заголовок как у Yoast на главной с пагинацией: «Сайт - Page 2 - Описание».
// The title like Yoast on a paginated home page: "Site - Page 2 - Tagline".
export async function generateMetadata(props: PageProps<"/page/[n]">): Promise<Metadata> {
  const n = Number((await props.params).n);
  const { data: site } = await getSiteSettings();
  return {
    title: { absolute: [site.title, `Page ${n}`, site.description].filter(Boolean).join(" - ") },
    alternates: { canonical: `/page/${n}` },
  };
}

export default function PostsPage(props: PageProps<"/page/[n]">) {
  // params читаем ВНУТРИ <Suspense>: так Next может отдать общий «каркас» страницы
  // сразу, а контент для конкретного URL — дорисовать (см. доку ISR with Cache Components).
  // We read params INSIDE <Suspense>: this lets Next send the shared page "shell"
  // right away and stream in the content for the specific URL (see the ISR with Cache Components docs).
  return (
    <Suspense fallback={<PageFallback variant="list" />}>
      <PostsPageContent params={props.params} />
    </Suspense>
  );
}

async function PostsPageContent({
  params,
}: Pick<PageProps<"/page/[n]">, "params">) {
  const n = parsePageNumber((await params).n);
  if (n === 1) permanentRedirect("/");

  const { data: reading } = await getReadingSettings();
  if (reading.showOnFront !== "posts") notFound();

  const result = await getPosts(n);
  if (result.ok && result.data.posts.length === 0) notFound();

  return <PostList result={result} hrefFor={(n) => pagedHref("", n)} search />;
}
