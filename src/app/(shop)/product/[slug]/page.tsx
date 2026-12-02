import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { ProductView } from "@/components/shop/product-view";
import { toMetadata } from "@/lib/seo";
import { getReadingSettings } from "@/lib/wp";
import { EMPTY_FILTERS, getProduct, getProducts } from "@/lib/woo";
import { PageFallback } from "@/components/site/loading-fallback";

/**
 * /product/hoodie — страница товара (single-product.php).
 * Proxy заранее отдаёт 404 для несуществующих товаров (Store API ?slug=),
 * здесь notFound() — страховка.
 *
 * /product/hoodie — the product page (single-product.php).
 * The Proxy already returns 404 for non-existent products (Store API ?slug=),
 * notFound() here is a safety net.
 */

// Пререндерим товары с первой страницы каталога, остальные соберутся при первом заходе (ISR).
// Prerender products from the first catalog page; the rest are built on first visit (ISR).
export async function generateStaticParams() {
  const { data } = await getProducts(EMPTY_FILTERS, 1);
  const params = data.products.map((p) => ({ slug: p.slug }));
  return params.length ? params : [{ slug: "sample-product" }];
}

export async function generateMetadata(props: PageProps<"/product/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  const [{ data: reading }, { data: product }] = await Promise.all([getReadingSettings(), getProduct(slug)]);
  if (!product) return {};
  const meta = toMetadata(product.seo, product.name, reading.blogPublic);
  // og:image — фото товара, если Yoast своё не задал.
  // og:image — the product photo, if Yoast didn't set its own.
  return product.seo.ogImage || !product.image
    ? meta
    : { ...meta, openGraph: { ...meta.openGraph, images: [{ url: product.image.url }] } };
}

export default function ProductPage(props: PageProps<"/product/[slug]">) {
  return (
    <Suspense fallback={<PageFallback />}>
      <ProductContent params={props.params} />
    </Suspense>
  );
}

async function ProductContent({ params }: Pick<PageProps<"/product/[slug]">, "params">) {
  const { slug } = await params;
  const result = await getProduct(slug);
  if (!result.ok) throw new Error(result.error.message);
  if (!result.data) notFound();
  return <ProductView product={result.data} />;
}
