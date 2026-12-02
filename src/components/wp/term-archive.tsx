import { YoastBreadcrumbs } from "@/components/seo/yoast-breadcrumbs";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";

import { JsonLd } from "@/components/seo/json-ld";
import { PageFallback } from "@/components/site/loading-fallback";
import { PostList, pagedHref } from "@/components/wp/post-list";
import { parsePageNumber } from "@/lib/route-params";
import { pagedTitle, toMetadata } from "@/lib/seo";
import {
  getRouting,
  taxonomyBase,
  getPosts,
  getReadingSettings,
  getTerm,
  type Taxonomy,
} from "@/lib/wp";
import { samePath } from "@/lib/wp/utils";

/**
 * Архив рубрики/метки — аналог category.php / tag.php (archive.php).
 * Один модуль на обе таксономии: app/(blog)/category/[...path] и app/(blog)/tag/[...path]
 * только передают сюда, какая таксономия.
 *
 * URL: /category/parent/child          → страница 1
 *      /category/parent/child/page/3   → страница 3
 *
 * Category/tag archive — the equivalent of category.php / tag.php (archive.php).
 * One module for both taxonomies: app/(blog)/category/[...path] and app/(blog)/tag/[...path]
 * only pass in which taxonomy it is.
 *
 * URL: /category/parent/child          → page 1
 *      /category/parent/child/page/3   → page 3
 */

const LABEL: Record<Taxonomy, string> = {
  category: "Category",
  post_tag: "Tag",
};

/** ["parent","child","page","3"] → { path: "parent/child", n: 3 } */
function splitPaged(segments: string[]): { path: string; n: number } {
  if (segments.length >= 3 && segments.at(-2) === "page") {
    return {
      path: segments.slice(0, -2).join("/"),
      n: parsePageNumber(segments.at(-1)!),
    };
  }
  return { path: segments.join("/"), n: 1 };
}

// generateMetadata для архива: <title>, description, canonical — как Yoast в wp_head().
// generateMetadata for the archive: <title>, description, canonical — like Yoast in wp_head().
export async function termArchiveMetadata(
  taxonomy: Taxonomy,
  params: Promise<{ path: string[] }>,
): Promise<Metadata> {
  const { path, n } = splitPaged((await params).path);
  const [{ data: term }, { data: reading }] = await Promise.all([
    getTerm(taxonomy, path),
    getReadingSettings(),
  ]);
  if (!term) return {};
  const meta = toMetadata(term.seo, term.name, reading.blogPublic);
  return n > 1
    ? {
        ...meta,
        title: pagedTitle(meta.title, n),
        alternates: { canonical: pagedHref(term.path, n) },
      }
    : meta;
}

export function TermArchive({
  taxonomy,
  params,
}: {
  taxonomy: Taxonomy;
  params: Promise<{ path: string[] }>;
}) {
  return (
    <Suspense fallback={<PageFallback variant="list" />}>
      <TermArchiveContent taxonomy={taxonomy} params={params} />
    </Suspense>
  );
}

async function TermArchiveContent({
  taxonomy,
  params,
}: {
  taxonomy: Taxonomy;
  params: Promise<{ path: string[] }>;
}) {
  const { path, n } = splitPaged((await params).path);

  const termResult = await getTerm(taxonomy, path);
  if (!termResult.ok) throw new Error(termResult.error.message);
  const term = termResult.data;
  if (!term) notFound();

  // Страховки на случай, если запрос дошёл мимо Proxy:
  // неканонический путь (не тот родитель) и /page/1 → на канонический адрес.
  // Safeguards in case the request got past the Proxy:
  // a non-canonical path (wrong parent) and /page/1 → redirect to the canonical URL.
  const canonical = pagedHref(term.path, n);
  // База — из «Постоянных ссылок» WP (getRouting), а не константа: «Префикс рубрик» может быть свой.
  // The base comes from WP Permalinks (getRouting), not a constant: the category base may be custom.
  const routing = await getRouting();
  const requested = pagedHref(`/${taxonomyBase(routing, taxonomy)}/${path}`, n);
  if (!samePath(canonical, requested)) permanentRedirect(canonical);

  // WP_Query с cat=ID / tag_id=ID — тот же getPosts, только с фильтром.
  // WP_Query with cat=ID / tag_id=ID — the same getPosts, just with a filter.
  const result = await getPosts(n, { kind: taxonomy, id: term.id });
  if (n > 1 && result.ok && result.data.posts.length === 0) notFound();

  return (
    <>
      <JsonLd json={term.seo.schema} />
      <PostList
        result={result}
        hrefFor={(page) => pagedHref(term.path, page)}
        breadcrumbs={<YoastBreadcrumbs schema={term.seo.schema} />}
        eyebrow={LABEL[taxonomy]}
        title={term.name}
        description={term.description || undefined}
        emptyText="There are no posts here yet."
      />
    </>
  );
}
