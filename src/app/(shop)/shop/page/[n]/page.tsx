import type { Metadata } from "next";
import { permanentRedirect } from "next/navigation";
import { Suspense } from "react";

import { ShopView, shopMetadata } from "@/components/shop/shop-view";
import { parsePageNumber } from "@/lib/route-params";
import { PageFallback } from "@/components/site/loading-fallback";
import { EMPTY_FILTERS } from "@/lib/woo/filters";

/**
 * /shop/page/2 — пагинация каталога без фильтров, как в WooCommerce. Статичная (ISR), как и /shop:
 * с фильтрами Proxy отправляет запрос на /shop/filtered/[n].
 *
 * /shop/page/2 — catalog pagination without filters, as in WooCommerce. Static (ISR), like /shop:
 * with filters the Proxy sends the request to /shop/filtered/[n].
 */

// Пререндерим вторую страницу; остальные соберутся при первом заходе и попадут в кэш.
// Prerender page two; the rest are built on first visit and cached.
export function generateStaticParams() {
  return [{ n: "2" }];
}

export async function generateMetadata(props: PageProps<"/shop/page/[n]">): Promise<Metadata> {
  const n = Number((await props.params).n);
  return shopMetadata(Number.isInteger(n) && n > 0 ? n : 1, EMPTY_FILTERS);
}

export default function ShopPagedPage(props: PageProps<"/shop/page/[n]">) {
  return (
    <Suspense fallback={<PageFallback variant="grid" />}>
      <ShopPagedContent params={props.params} />
    </Suspense>
  );
}

async function ShopPagedContent({ params }: Pick<PageProps<"/shop/page/[n]">, "params">) {
  const n = parsePageNumber((await params).n);
  // /shop/page/1 → /shop (страховка; основной редирект делает Proxy).
  // /shop/page/1 → /shop (safety net; the main redirect is done by the Proxy).
  if (n === 1) permanentRedirect("/shop");
  return <ShopView page={n} filters={EMPTY_FILTERS} />;
}
