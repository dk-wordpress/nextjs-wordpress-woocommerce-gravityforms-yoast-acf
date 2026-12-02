import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PageFallback } from "@/components/site/loading-fallback";
import { PostList, pagedHref } from "@/components/wp/post-list";
import { parsePageNumber } from "@/lib/route-params";
import { pagedTitle, toMetadata } from "@/lib/seo";
import { getContentList, getContentType, getCustomTaxonomy, getCustomTerm, getReadingSettings } from "@/lib/wp";

/**
 * Архив термина своей таксономии: /skill/design(/page/2) → /cpt-tax/skill/design/page/{n}. Аналог taxonomy-{tax}.php.
 * Записи — первого типа, к которому привязана таксономия.
 *
 * A custom taxonomy term archive: /skill/design(/page/2) → /cpt-tax/skill/design/page/{n}. Like taxonomy-{tax}.php.
 * Items are of the first post type the taxonomy is attached to.
 */
type Props = PageProps<"/cpt-tax/[taxonomy]/[...path]">;

export function generateStaticParams() {
  return [{ taxonomy: "_", path: ["_", "page", "1"] }];
}

/** [...term, "page", N] → { path, n } (proxy всегда добавляет /page/N). / The proxy always appends /page/N. */
function split(segments: string[]) {
  return { path: segments.slice(0, -2).join("/"), n: parsePageNumber(segments.at(-1)!) };
}

async function load(params: Props["params"]) {
  const { taxonomy: name, path: segments } = await params;
  const { path, n } = split(segments);
  const taxonomy = await getCustomTaxonomy(name);
  if (!taxonomy) return null;
  const [term, type] = await Promise.all([getCustomTerm(taxonomy, path), getContentType(taxonomy.types[0] ?? "")]);
  return { taxonomy, term, type, n };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [loaded, { data: reading }] = await Promise.all([load(params), getReadingSettings()]);
  const term = loaded?.term.data;
  if (!loaded || !term) return {};
  const meta = toMetadata(term.seo, term.name, reading.blogPublic);
  return loaded.n > 1 ? { ...meta, title: pagedTitle(meta.title, loaded.n), alternates: { canonical: pagedHref(term.path, loaded.n) } } : meta;
}

export default function Page({ params }: Props) {
  return (
    <Suspense fallback={<PageFallback variant="list" />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: Pick<Props, "params">) {
  const loaded = await load(params);
  if (!loaded || !loaded.type) notFound();
  if (!loaded.term.ok) throw new Error(loaded.term.error.message);
  const term = loaded.term.data;
  if (!term) notFound();
  const result = await getContentList(loaded.type, loaded.n, { restBase: loaded.taxonomy.restBase, id: term.id });
  if (loaded.n > 1 && result.ok && result.data.posts.length === 0) notFound();
  return (
    <PostList
      result={result}
      hrefFor={(page) => pagedHref(term.path, page)}
      eyebrow={loaded.taxonomy.label}
      title={term.name}
      description={term.description || undefined}
      emptyText="Nothing here yet."
    />
  );
}
