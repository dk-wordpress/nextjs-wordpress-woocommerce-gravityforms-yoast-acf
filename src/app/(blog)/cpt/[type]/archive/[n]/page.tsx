import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PageFallback } from "@/components/site/loading-fallback";
import { PostList, pagedHref } from "@/components/wp/post-list";
import { parsePageNumber } from "@/lib/route-params";
import { pagedTitle } from "@/lib/seo";
import { getContentList, getContentType } from "@/lib/wp";

/**
 * Архив своего типа: /work, /work/page/2 → /cpt/portfolio/archive/{n}. Аналог archive-{post_type}.php.
 * A custom post type archive: /work, /work/page/2 → /cpt/portfolio/archive/{n}. Like archive-{post_type}.php.
 */
type Props = PageProps<"/cpt/[type]/archive/[n]">;

export function generateStaticParams() {
  return [{ type: "_", n: "1" }];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { type: name, n } = await params;
  const type = await getContentType(name);
  return type ? { title: pagedTitle(type.label, Number(n)), alternates: { canonical: archiveHref(type.archive!, Number(n)) } } : {};
}

const archiveHref = (archive: string, n: number) => pagedHref(`/${archive}`, n);

export default function Page({ params }: Props) {
  return (
    <Suspense fallback={<PageFallback variant="list" />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: Pick<Props, "params">) {
  const { type: name, n: raw } = await params;
  const n = parsePageNumber(raw);
  const type = await getContentType(name);
  if (!type?.archive) notFound();
  const result = await getContentList(type, n);
  if (n > 1 && result.ok && result.data.posts.length === 0) notFound();
  return (
    <PostList
      result={result}
      hrefFor={(page) => archiveHref(type.archive!, page)}
      eyebrow="Archive"
      title={type.label}
      emptyText={`There are no ${type.label.toLowerCase()} yet.`}
    />
  );
}
