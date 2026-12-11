import type { Metadata } from "next";
import { Suspense } from "react";

import { ShopView, filtersFrom, shopMetadata } from "@/components/shop/shop-view";
import { parsePageNumber } from "@/lib/route-params";
import { PageFallback } from "@/components/site/loading-fallback";

/**
 * Каталог С ФИЛЬТРАМИ: /shop?filter_color=blue и /shop/page/2?orderby=price.
 * Внутренний адрес: Proxy переписывает сюда запросы с фильтрами (в браузере остаётся /shop?…),
 * а прямой заход на /shop/filtered/… отдаёт 404. Фильтры — в searchParams, их у каждого
 * посетителя свои, поэтому список рендерится на запрос внутри <Suspense>; сами данные
 * при этом из 'use cache' (getProducts и т.д.).
 *
 * The catalog WITH FILTERS: /shop?filter_color=blue and /shop/page/2?orderby=price.
 * An internal URL: the Proxy rewrites filtered requests here (the browser keeps /shop?…),
 * and opening /shop/filtered/… directly returns 404. Filters live in searchParams, which differ
 * per visitor, so the list renders per request inside <Suspense>; the data itself
 * still comes from 'use cache' (getProducts etc.).
 */

// С Cache Components нужен хотя бы один вариант для пререндера «каркаса».
// With Cache Components at least one variant is needed to prerender the "shell".
export function generateStaticParams() {
  return [{ n: "1" }];
}

export async function generateMetadata(props: PageProps<"/shop/filtered/[n]">): Promise<Metadata> {
  const n = Number((await props.params).n);
  return shopMetadata(Number.isInteger(n) && n > 0 ? n : 1, await filtersFrom(props.searchParams));
}

export default function ShopFilteredPage(props: PageProps<"/shop/filtered/[n]">) {
  return (
    <Suspense fallback={<PageFallback variant="grid" />}>
      <ShopFilteredContent {...props} />
    </Suspense>
  );
}

async function ShopFilteredContent({ params, searchParams }: PageProps<"/shop/filtered/[n]">) {
  const n = parsePageNumber((await params).n);
  return <ShopView page={n} filters={await filtersFrom(searchParams)} />;
}
