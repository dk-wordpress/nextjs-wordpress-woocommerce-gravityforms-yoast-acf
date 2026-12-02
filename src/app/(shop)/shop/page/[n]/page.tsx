import type { Metadata } from "next";
import { permanentRedirect } from "next/navigation";
import { Suspense } from "react";

import { ShopView, shopMetadata } from "@/components/shop/shop-view";
import { parsePageNumber } from "@/lib/route-params";
import { PageFallback } from "@/components/site/loading-fallback";

/**
 * /shop/page/2 — пагинация каталога, как в WooCommerce.
 *
 * /shop/page/2 — catalog pagination, as in WooCommerce.
 */

// С Cache Components нужен хотя бы один вариант для пререндера «каркаса».
// With Cache Components at least one variant is needed to prerender the "shell".
export function generateStaticParams() {
  return [{ n: "2" }];
}

export async function generateMetadata(props: PageProps<"/shop/page/[n]">): Promise<Metadata> {
  const n = Number((await props.params).n);
  return shopMetadata(Number.isInteger(n) && n > 0 ? n : 1, props.searchParams);
}

export default function ShopPagedPage(props: PageProps<"/shop/page/[n]">) {
  return (
    <Suspense fallback={<PageFallback variant="grid" />}>
      <ShopPagedContent {...props} />
    </Suspense>
  );
}

async function ShopPagedContent({ params, searchParams }: PageProps<"/shop/page/[n]">) {
  const n = parsePageNumber((await params).n);
  // /shop/page/1 → /shop (страховка; основной редирект делает Proxy).
  // /shop/page/1 → /shop (safety net; the main redirect is done by the Proxy).
  if (n === 1) permanentRedirect("/shop");
  return <ShopView page={n} searchParams={searchParams} />;
}
