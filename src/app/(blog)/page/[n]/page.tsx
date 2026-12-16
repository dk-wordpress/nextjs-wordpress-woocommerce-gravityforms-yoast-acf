import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";

import { PostList, pagedHref } from "@/components/wp/post-list";
import { parsePageNumber } from "@/lib/route-params";
import { getPosts, getReadingSettings, getSiteSettings } from "@/lib/wp";
import { PageFallback } from "@/components/site/loading-fallback";
import { blogPageParams } from "@/lib/prerender";

/**
 * /page/2, /page/3… — пагинация главной, когда на ней «Latest posts».
 * Как в WP: при статической главной таких URL нет → 404.
 *
 * /page/2, /page/3… — home page pagination when it shows "Latest posts".
 * Like in WP: with a static front page these URLs don't exist → 404.
 */

// Все страницы ленты — при сборке (см. lib/prerender.ts): после деплоя /page/3 не ждёт сборку.
// С cacheComponents нужен хотя бы один вариант — отсюда запасной { n: "2" }.
// All feed pages at build time (see lib/prerender.ts): after a deploy /page/3 doesn't wait for a build.
// With cacheComponents at least one variant is required — hence the { n: "2" } fallback.
export async function generateStaticParams() {
  const params = await blogPageParams();
  return params.length ? params : [{ n: "2" }];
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
