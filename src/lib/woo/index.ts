import "server-only";

import { cacheTag } from "next/cache";
import { TAG, productTag } from "@/lib/cache-tags";

import { attempt, commentsTag, type WpResult, withLifetime } from "@/lib/wp";
import { fetchYoastSeo } from "@/lib/wp/rest";

import type { ShopFilters } from "./filters";
import {
  fetchAttributes,
  fetchCategories,
  fetchCollectionData,
  fetchCurrency,
  fetchProductDetail,
  fetchProductReviews,
  fetchProductWidget,
  fetchProducts,
  fetchRelatedProducts,
  fetchReviews,
  fetchTags,
} from "./store-api";
import type {
  CollectionData,
  Currency,
  ProductAttribute,
  ProductCategory,
  ProductDetail,
  ProductList,
  ProductReviewFull,
  ProductReview,
  ProductSummary,
  ProductTag,
} from "./types";

// ─────────────────────────────────────────────────────────────
// Публичный API магазина для компонентов — как lib/wp/index.ts:
// 'use cache' + WpResult (ошибки — значением, а не throw).
// Тег "woo" у всех запросов: один revalidateTag("woo") из вебхука WooCommerce
// (product.updated) сбросит весь каталог.
//
// The store's public API for components — like lib/wp/index.ts:
// 'use cache' + WpResult (errors as values, not throw).
// Every request gets the "woo" tag: a single revalidateTag("woo") from the WooCommerce webhook
// (product.updated) purges the whole catalog.
// ─────────────────────────────────────────────────────────────

export type * from "./types";
export * from "./filters";

/**
 * Товаров на странице каталога. В WooCommerce это «товаров в ряду × рядов»
 * (Внешний вид → Настроить → WooCommerce → Каталог), Store API эту настройку не отдаёт.
 * 12 = 3 колонки × 4 ряда — делится и на 2, и на 3 колонки сетки.
 *
 * Products per catalog page. In WooCommerce it's "products per row × rows"
 * (Appearance → Customize → WooCommerce → Product Catalog); the Store API doesn't expose this setting.
 * 12 = 3 columns × 4 rows — divisible by both 2 and 3 grid columns.
 */
export const SHOP_PER_PAGE = 12;

/** Общая «обвязка» кэша: тег, время жизни по результату. / Shared cache wrapper: tag, lifetime based on the result. */
async function cached<T>(label: string, fallback: T, fn: () => Promise<T>): Promise<WpResult<T>> {
  cacheTag(TAG.woo);
  const result = await attempt(label, fallback, fn);
  return withLifetime(result);
}

export async function getCurrency(): Promise<WpResult<Currency | null>> {
  "use cache: remote";
  return cached("Store currency", null, fetchCurrency);
}

/** minor unit нужен, чтобы перевести цены из URL (лари) в «тетри» Store API. / minor unit is needed to convert URL prices (lari) to Store API "tetri". */
async function minorUnit(): Promise<number> {
  return (await getCurrency()).data?.minorUnit ?? 2;
}

async function cachedProducts(filters: ShopFilters, page: number, unit: number) {
  "use cache";
  return cached<ProductList>(
    `Products, page ${page}`,
    { products: [], page, perPage: SHOP_PER_PAGE, total: 0, totalPages: 0 },
    () => fetchProducts(filters, page, SHOP_PER_PAGE, unit),
  );
}

/** Страница каталога с фильтрами. filters — объект: 'use cache' сделает из него ключ. / A filtered catalog page. filters is an object: 'use cache' turns it into a key. */
export async function getProducts(filters: ShopFilters, page = 1): Promise<WpResult<ProductList>> {
  return cachedProducts(filters, page, await minorUnit());
}

async function cachedCollection(filters: ShopFilters, taxonomies: string[], unit: number) {
  "use cache";
  return cached<CollectionData>(
    "Filter data",
    { priceRange: null, currency: null, attributeCounts: {}, ratingCounts: {}, stockCounts: {} },
    () => fetchCollectionData(filters, taxonomies, unit),
  );
}

/** Счётчики для виджетов-фильтров с учётом уже выбранных фильтров. / Counts for filter widgets, accounting for already selected filters. */
export async function getCollectionData(
  filters: ShopFilters,
  attributeTaxonomies: string[],
): Promise<WpResult<CollectionData>> {
  return cachedCollection(filters, attributeTaxonomies, await minorUnit());
}

export async function getProductCategories(): Promise<WpResult<ProductCategory[]>> {
  "use cache: remote";
  return cached("Product categories", [], fetchCategories);
}

export async function getProductTags(): Promise<WpResult<ProductTag[]>> {
  "use cache: remote";
  return cached("Product tags", [], fetchTags);
}

export async function getProductAttributes(): Promise<WpResult<ProductAttribute[]>> {
  "use cache: remote";
  return cached("Product attributes", [], fetchAttributes);
}

export async function getProductWidget(
  kind: "on_sale" | "featured" | "top_rated",
  limit = 4,
): Promise<WpResult<ProductSummary[]>> {
  "use cache: remote";
  return cached(`Products widget "${kind}"`, [], () => fetchProductWidget(kind, limit));
}

export async function getRecentReviews(limit = 4): Promise<WpResult<ProductReview[]>> {
  "use cache: remote";
  return cached("Recent reviews", [], () => fetchReviews(limit));
}

// ── Страница товара / Product page ───────────────────────────

export { PRODUCT_BASE } from "./store-api";

async function cachedProduct(slug: string): Promise<WpResult<ProductDetail | null>> {
  "use cache: remote";
  // Тег конкретного товара: вебхук product.updated сбросит только его страницу.
  // A per-product tag: the product.updated webhook purges only that product's page.
  cacheTag(productTag(slug));
  return cached(`Product "${slug}"`, null, () =>
    fetchProductDetail(slug, (path) => fetchYoastSeo("product", slug, path)),
  );
}

/** data === null и ok === true → товара нет (404). / data === null and ok === true → no such product (404). */
export function getProduct(slug: string): Promise<WpResult<ProductDetail | null>> {
  return cachedProduct(slug);
}

export async function getRelatedProducts(productId: number, limit = 4): Promise<WpResult<ProductSummary[]>> {
  "use cache: remote";
  return cached("Related products", [], () => fetchRelatedProducts(productId, limit));
}

export async function getProductReviews(productId: number): Promise<WpResult<ProductReviewFull[]>> {
  "use cache: remote";
  // Тот же тег, что у комментариев: отправка отзыва (submitCommentAction) сбросит этот кэш.
  // Same tag as comments: submitting a review (submitCommentAction) purges this cache.
  cacheTag(commentsTag(productId));
  return cached("Product reviews", [], () => fetchProductReviews(productId));
}
