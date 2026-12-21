import type { Metadata } from "next";
import { Suspense } from "react";

import { ShopView, shopMetadata } from "@/components/shop/shop-view";
import { parsePageNumber } from "@/lib/route-params";
import { PageFallback } from "@/components/site/loading-fallback";
import { EMPTY_FILTERS } from "@/lib/woo/filters";
import { shopPageParams } from "@/lib/prerender";

/**
 * Каталог БЕЗ фильтров: /shop и /shop/page/2 (archive-product.php). Внутренний адрес —
 * Proxy переписывает сюда /shop → /shop/catalog/1 и /shop/page/N → /shop/catalog/N
 * (в браузере адрес не меняется), прямой заход на /shop/catalog/… — 404.
 * С фильтрами (?filter_color=…, ?orderby=…) Proxy отправляет запрос на /shop/filtered/[n].
 *
 * searchParams здесь НЕ читаем → страница целиком статичная и лежит в кэше CDN.
 *
 * Зачем внутренний адрес, а не app/shop/page.tsx. Клиентский роутер Next 16 запоминает
 * «адрес → маршрут» (optimistic routing) и для /shop?filter_color=red берёт уже известный
 * маршрут /shop, считая, что query на маршрут не влияет. Статичная страница /shop к тому
 * времени лежит в клиентском кэше (prefetch ссылки «Shop» в меню) → роутер показывает её,
 * не спрашивая сервер, и Proxy даже не узнаёт о фильтре: URL меняется, товары — нет.
 * Если же маршрут не совпадает с URL (/shop → shop/catalog/[n]), роутер видит rewrite,
 * ничего не запоминает и каждый новый адрес спрашивает у сервера.
 *
 * The catalog WITHOUT filters: /shop and /shop/page/2 (archive-product.php). An internal URL —
 * the Proxy rewrites /shop → /shop/catalog/1 and /shop/page/N → /shop/catalog/N
 * (the browser URL stays), opening /shop/catalog/… directly returns 404.
 * With filters (?filter_color=…, ?orderby=…) the Proxy sends the request to /shop/filtered/[n].
 *
 * We do NOT read searchParams here → the page is fully static and lives in the CDN cache.
 *
 * Why an internal URL instead of app/shop/page.tsx. The Next 16 client router remembers
 * "URL → route" (optimistic routing) and for /shop?filter_color=red reuses the known /shop
 * route, assuming the query doesn't affect the route. By then the static /shop page sits in the
 * client cache (the "Shop" menu link was prefetched) → the router shows it without asking the
 * server, and the Proxy never sees the filter: the URL changes, the products don't.
 * When the route doesn't match the URL (/shop → shop/catalog/[n]), the router detects a rewrite,
 * remembers nothing and asks the server for every new URL.
 */

// Все страницы каталога — при сборке (см. lib/prerender.ts). / All catalog pages at build time.
export async function generateStaticParams() {
  return [{ n: "1" }, ...(await shopPageParams())];
}

export async function generateMetadata(props: PageProps<"/shop/catalog/[n]">): Promise<Metadata> {
  const n = Number((await props.params).n);
  return shopMetadata(Number.isInteger(n) && n > 0 ? n : 1, EMPTY_FILTERS);
}

export default function ShopCatalogPage(props: PageProps<"/shop/catalog/[n]">) {
  return (
    <Suspense fallback={<PageFallback variant="grid" />}>
      <ShopCatalogContent params={props.params} />
    </Suspense>
  );
}

async function ShopCatalogContent({ params }: Pick<PageProps<"/shop/catalog/[n]">, "params">) {
  const n = parsePageNumber((await params).n);
  return <ShopView page={n} filters={EMPTY_FILTERS} />;
}
