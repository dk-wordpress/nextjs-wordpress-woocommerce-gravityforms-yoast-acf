import type { Metadata } from "next";
import { Suspense } from "react";

import { ShopView, shopMetadata } from "@/components/shop/shop-view";
import { PageFallback } from "@/components/site/loading-fallback";

/**
 * /shop — каталог WooCommerce (archive-product.php).
 * Явный маршрут app/shop важнее catch-all [...path], поэтому WP-страница «Shop»
 * сюда не попадает как обычная страница — берём из неё только заголовок и SEO.
 * Фильтры — в searchParams (?filter_color=…), поэтому контент читается внутри <Suspense>.
 *
 * /shop — the WooCommerce catalog (archive-product.php).
 * The explicit app/shop route wins over the catch-all [...path], so the WP "Shop" page
 * doesn't land here as a regular page — we only take its title and SEO.
 * Filters live in searchParams (?filter_color=…), so the content is read inside <Suspense>.
 */
export async function generateMetadata(props: PageProps<"/shop">): Promise<Metadata> {
  return shopMetadata(1, props.searchParams);
}

export default function ShopPage(props: PageProps<"/shop">) {
  return (
    <Suspense fallback={<PageFallback variant="grid" />}>
      <ShopView page={1} searchParams={props.searchParams} />
    </Suspense>
  );
}
