import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { JsonLd } from "@/components/seo/json-ld";
import { YoastBreadcrumbs } from "@/components/seo/yoast-breadcrumbs";
import { PageFallback } from "@/components/site/loading-fallback";
import { PostList, pagedHref } from "@/components/wp/post-list";
import { parsePageNumber } from "@/lib/route-params";
import { pagedTitle, toMetadata } from "@/lib/seo";
import { getAuthor, getPosts, getReadingSettings } from "@/lib/wp";

/**
 * Архив автора — аналог author.php: /blog/author/demo, /blog/author/demo/page/2.
 * Proxy переписывает публичный адрес на этот внутренний маршрут /author/…, как с рубриками.
 *
 * Author archive — the equivalent of author.php: /blog/author/demo, /blog/author/demo/page/2.
 * The Proxy rewrites the public URL to this internal /author/… route, like with categories.
 */

/** ["demo","page","2"] → { slug: "demo", n: 2 }; лишние сегменты → 404. / extra segments → 404. */
function parse(segments: string[]): { slug: string; n: number } {
  if (segments.length === 1) return { slug: segments[0], n: 1 };
  if (segments.length === 3 && segments[1] === "page") return { slug: segments[0], n: parsePageNumber(segments[2]) };
  notFound();
}

// Хотя бы один путь для сборки (Cache Components). / At least one path for the build (Cache Components).
export function generateStaticParams() {
  return [{ path: ["demo"] }];
}

export async function generateMetadata(props: PageProps<"/author/[...path]">): Promise<Metadata> {
  const { slug, n } = parse((await props.params).path);
  const [{ data: author }, { data: reading }] = await Promise.all([getAuthor(slug), getReadingSettings()]);
  if (!author) return {};
  // SEO из Yoast (title «demo, Author at Demo», canonical, OG) — как wp_head() на author.php.
  // SEO from Yoast (title "demo, Author at Demo", canonical, OG) — like wp_head() on author.php.
  const meta = toMetadata(author.seo, author.name, reading.blogPublic);
  return n > 1 ? { ...meta, title: pagedTitle(meta.title, n), alternates: { canonical: pagedHref(author.path, n) } } : meta;
}

export default function AuthorArchivePage(props: PageProps<"/author/[...path]">) {
  return (
    <Suspense fallback={<PageFallback variant="list" />}>
      <Content params={props.params} />
    </Suspense>
  );
}

async function Content({ params }: Pick<PageProps<"/author/[...path]">, "params">) {
  const { slug, n } = parse((await params).path);
  const authorResult = await getAuthor(slug);
  if (!authorResult.ok) throw new Error(authorResult.error.message);
  const author = authorResult.data;
  if (!author) notFound();

  // WP_Query с author=ID — тот же getPosts, только фильтр другой.
  // WP_Query with author=ID — the same getPosts, just a different filter.
  const result = await getPosts(n, { kind: "author", id: author.id });
  if (n > 1 && result.ok && result.data.posts.length === 0) notFound();

  return (
    <>
      <JsonLd json={author.seo.schema} />
      <PostList
        result={result}
        hrefFor={(page) => pagedHref(author.path, page)}
        breadcrumbs={<YoastBreadcrumbs schema={author.seo.schema} />}
        eyebrow="Author"
        title={author.name}
        description={author.description || undefined}
        emptyText="This author has no posts yet."
      />
    </>
  );
}
