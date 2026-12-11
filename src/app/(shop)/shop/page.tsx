import type { Metadata } from "next";
import { Suspense } from "react";

import { ShopView, shopMetadata } from "@/components/shop/shop-view";
import { PageFallback } from "@/components/site/loading-fallback";
import { EMPTY_FILTERS } from "@/lib/woo/filters";

/**
 * /shop — каталог WooCommerce (archive-product.php) БЕЗ фильтров.
 * Явный маршрут app/shop важнее catch-all [...path], поэтому WP-страница «Shop»
 * сюда не попадает как обычная страница — берём из неё только заголовок и SEO.
 *
 * searchParams здесь НЕ читаем: тогда страница целиком статичная и лежит в кэше CDN
 * (как обычная страница WP). Адреса с фильтрами (?filter_color=…, ?orderby=…) Proxy
 * переписывает на динамический маршрут /shop/filtered/[n] — адрес в браузере не меняется.
 * Аналогия с WP: page cache отдаёт «голый» архив, а запросы с query string идут мимо кэша.
 *
 * /shop — the WooCommerce catalog (archive-product.php) WITHOUT filters.
 * The explicit app/shop route wins over the catch-all [...path], so the WP "Shop" page
 * doesn't land here as a regular page — we only take its title and SEO.
 *
 * We do NOT read searchParams here: then the page is fully static and lives in the CDN cache
 * (like a regular WP page). URLs with filters (?filter_color=…, ?orderby=…) are rewritten by the Proxy
 * to the dynamic /shop/filtered/[n] route — the browser URL doesn't change.
 * WP analogy: the page cache serves the bare archive, requests with a query string bypass the cache.
 */
export function generateMetadata(): Promise<Metadata> {
  return shopMetadata(1, EMPTY_FILTERS);
}

export default function ShopPage() {
  return (
    <Suspense fallback={<PageFallback variant="grid" />}>
      <ShopView page={1} filters={EMPTY_FILTERS} />
    </Suspense>
  );
}
