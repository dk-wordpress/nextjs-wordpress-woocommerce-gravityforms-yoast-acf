import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { pagedTitle } from "@/lib/seo";
import { PageFallback } from "@/components/site/loading-fallback";
import { PostList } from "@/components/wp/post-list";
import { getPosts, getReadingSettings, getRouting, getSiteSettings } from "@/lib/wp";
import {
  dateArchivePath,
  dateArchiveTitle,
  parseDateArchive,
} from "@/lib/wp/date-archive";

/**
 * Архив по дате — аналог date.php (archive.php): /blog/2023, /blog/2023/01, /blog/2023/01/13.
 * Публичный адрес /blog/… Proxy переписывает (rewrite) на этот внутренний маршрут /date/…,
 * как с рубриками: адрес в браузере не меняется.
 *
 * Date archive — the equivalent of date.php (archive.php): /blog/2023, /blog/2023/01, /blog/2023/01/13.
 * The Proxy rewrites the public /blog/… URL to this internal /date/… route,
 * like with categories: the URL in the browser stays the same.
 */

// Хотя бы один путь для сборки: с Cache Components динамический сегмент без примеров не собирается.
// At least one path for the build: with Cache Components a dynamic segment without examples won't build.
export function generateStaticParams() {
  return [{ ymd: ["2023"] }];
}

export async function generateMetadata(
  props: PageProps<"/date/[...ymd]">,
): Promise<Metadata> {
  const parsed = parseDateArchive((await props.params).ymd);
  if (!parsed) return {};
  const [{ blogPublic }, { locale }] = await Promise.all([
    getReadingSettings().then((r) => r.data),
    getSiteSettings().then((r) => r.data),
  ]);
  const title = pagedTitle(dateArchiveTitle(parsed.date, locale), parsed.page);
  return {
    title,
    alternates: {
      canonical: dateArchivePath((await getRouting()).date, parsed.date, parsed.page),
    },
    // Как Yoast по умолчанию: архивы по датам не индексируются (дубли ленты), но ссылки — да.
    // Like Yoast by default: date archives aren't indexed (duplicates of the feed), links are followed.
    robots: { index: false, follow: blogPublic },
  };
}

export default function DateArchivePage(props: PageProps<"/date/[...ymd]">) {
  return (
    <Suspense fallback={<PageFallback variant="list" />}>
      <Content params={props.params} />
    </Suspense>
  );
}

async function Content({
  params,
}: Pick<PageProps<"/date/[...ymd]">, "params">) {
  const parsed = parseDateArchive((await params).ymd);
  if (!parsed) notFound();
  const { date, page } = parsed;

  // Тот же getPosts, что у ленты и рубрик, — только фильтр по дате (date_query).
  // The same getPosts as the feed and categories — just with a date filter (date_query).
  const [result, { date: dateBase }, { data: site }] = await Promise.all([
    getPosts(page, { kind: "date", ...date }),
    getRouting(),
    getSiteSettings(),
  ]);
  if (result.ok && result.data.posts.length === 0) notFound();

  return (
    <PostList
      result={result}
      hrefFor={(n) => dateArchivePath(dateBase, date, n)}
      eyebrow="Archives"
      title={dateArchiveTitle(date, site.locale).replace(/^\w+: /, "")}
      emptyText="There are no posts here yet."
    />
  );
}
