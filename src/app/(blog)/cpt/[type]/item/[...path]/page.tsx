import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PageFallback } from "@/components/site/loading-fallback";
import { PostView } from "@/components/wp/post-view";
import { toMetadata } from "@/lib/seo";
import { getContentItem, getContentType, getReadingSettings } from "@/lib/wp";

/**
 * Запись своего типа (CPT): /work/brand-refresh → (proxy rewrite) /cpt/portfolio/item/brand-refresh.
 * Аналог single-{post_type}.php. Шаблон — тот же, что у записи блога (PostView), без сайдбара блога.
 *
 * A custom post type item: /work/brand-refresh → (proxy rewrite) /cpt/portfolio/item/brand-refresh.
 * The equivalent of single-{post_type}.php. The template is the blog post's (PostView), without the blog sidebar.
 */
type Props = PageProps<"/cpt/[type]/item/[...path]">;

// С Cache Components нужен хотя бы один вариант; реальные адреса — по первому запросу (ISR).
// With Cache Components at least one variant is required; real URLs are rendered on first request (ISR).
export function generateStaticParams() {
  return [{ type: "_", path: ["_"] }];
}

async function load(params: Props["params"]) {
  const { type: name, path } = await params;
  const type = await getContentType(name);
  return type ? { type, result: await getContentItem(type, path.join("/")) } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [loaded, { data: reading }] = await Promise.all([load(params), getReadingSettings()]);
  const item = loaded?.result.data;
  return item ? toMetadata(item.seo, item.title, reading.blogPublic) : {};
}

export default function Page({ params }: Props) {
  return (
    <Suspense fallback={<PageFallback />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: Pick<Props, "params">) {
  const loaded = await load(params);
  if (!loaded) notFound();
  if (!loaded.result.ok) throw new Error(loaded.result.error.message);
  if (!loaded.result.data) notFound();
  return <PostView post={loaded.result.data} page={1} />;
}
