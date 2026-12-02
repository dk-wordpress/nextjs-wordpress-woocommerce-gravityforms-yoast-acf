import type { ReactNode } from "react";

import { JsonLd } from "@/components/seo/json-ld";
import { YoastBreadcrumbs } from "@/components/seo/yoast-breadcrumbs";
import type { WpPage } from "@/lib/wp";

import { WpTitle } from "./wp-content";
import { WpRichContent } from "./wp-rich-content";
import { WpImage } from "./wp-image";
import { FlexibleSections } from "@/components/flexible/flexible-sections";

/**
 * Одиночная страница — аналог page.php: заголовок + миниатюра + the_content().
 *
 * Single page — the equivalent of page.php: title + featured image + the_content().
 */
export function PageView({
  page,
  comments,
}: {
  page: WpPage;
  /** Слот под обсуждение — отдельный <Suspense>-блок со своими данными. / Slot for comments — a separate <Suspense> block with its own data. */
  comments?: ReactNode;
}) {
  return (
    // Та же ширина, что у хедера и футера: `container` без своего max-w-*.
    // Same width as the header and footer: `container` without its own max-w-*.
    <article className="container mx-auto px-4 py-8">
      <JsonLd json={page.seo.schema} />
      <YoastBreadcrumbs schema={page.seo.schema} className="mb-4" />
      <h1 className="mb-6 text-3xl font-bold tracking-tight">
        <WpTitle html={page.titleHtml} />
      </h1>
      {page.image && (
        <WpImage
          image={page.image}
          sizes="(min-width: 768px) 720px, 100vw"
          preload
          fit="natural"
          className="mb-8 rounded-lg"
        />
      )}
      {/* Пустой контент (страница целиком из секций ACF) не выводим. / Empty content (a page made of ACF sections) is skipped. */}
      {page.content.trim() && <WpRichContent html={page.content} />}
      <FlexibleSections sections={page.sections} />
      {comments}
    </article>
  );
}
