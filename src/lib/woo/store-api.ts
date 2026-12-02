import "server-only";

import { WP_URL } from "@/lib/wp/config";
import { WpRequestError } from "@/lib/wp/errors";
import type { SeoMeta, WpImage } from "@/lib/wp/types";
import { decodeEntities, stripTags, toHref } from "@/lib/wp/utils";

import type { ShopFilters } from "./filters";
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
  StockStatus,
} from "./types";
import { wpFetch } from "@/lib/wp/http";

/**
 * WooCommerce Store API (/wp-json/wc/store/v1) — официальный API WooCommerce
 * для headless-витрин: каталог, фильтры, корзина, оформление заказа.
 * В отличие от /wc/v3 (админский, нужны ключи с правами) он публичный и отдаёт
 * ровно то, что видит покупатель: цены с налогами, наличие, кнопки.
 *
 * WooGraphQL на сайте не установлен, поэтому магазин работает через Store API
 * в обоих режимах (WP_API=rest|graphql). Авторизация не нужна — каталог публичный.
 *
 * WooCommerce Store API (/wp-json/wc/store/v1) — the official WooCommerce API
 * for headless storefronts: catalog, filters, cart, checkout.
 * Unlike /wc/v3 (admin, needs keys with permissions) it's public and returns
 * exactly what the customer sees: prices with taxes, stock, buttons.
 *
 * WooGraphQL isn't installed on the site, so the store uses the Store API
 * in both modes (WP_API=rest|graphql). No auth needed — the catalog is public.
 */
const STORE = "/wp-json/wc/store/v1";

async function storeRequest<T>(path: string): Promise<{ data: T; headers: Headers }> {
  const res = await wpFetch(`${WP_URL}${STORE}${path}`);
  if (!res.ok) {
    throw new WpRequestError(`Store API ${res.status} ${res.statusText}`, {
      api: "rest",
      endpoint: `${STORE}${path}`,
      status: res.status,
    });
  }
  return { data: (await res.json()) as T, headers: res.headers };
}

// ── «Сырые» типы ответов Store API (только используемые поля) ──
// ── Raw Store API response types (only the fields we use) ──

interface RawCurrency {
  currency_code: string;
  currency_symbol: string;
  currency_minor_unit: number;
  currency_decimal_separator: string;
  currency_thousand_separator: string;
  currency_prefix: string;
  currency_suffix: string;
}

interface RawImage {
  src: string;
  alt: string;
}

interface RawProduct {
  id: number;
  name: string;
  slug: string;
  type: string;
  permalink: string;
  on_sale: boolean;
  is_in_stock: boolean;
  price_html: string;
  average_rating: string;
  review_count: number;
  images: RawImage[];
  categories: { id: number; name: string; slug: string; link: string }[];
  add_to_cart: { text: string; url: string };
  /** Только у featured-запроса знаем точно; в остальных — false. / Only known for sure in the featured request; false elsewhere. */
  featured?: boolean;
}

interface RawCollection {
  price_range: ({ min_price: string; max_price: string } & RawCurrency) | null;
  attribute_counts: { term: number; count: number }[] | null;
  rating_counts: { rating: number; count: number }[] | null;
  stock_status_counts: { status: StockStatus; count: string }[] | null;
}

// ── Фильтры → параметры Store API ──
// ── Filters → Store API params ──

/**
 * Наши фильтры (имена из URL WooCommerce) → query Store API.
 * Отличия: цены в Store API — в minor units (копейки), атрибуты — массивом,
 * сортировка — парой orderby + order.
 *
 * Our filters (names from WooCommerce URLs) → Store API query.
 * Differences: Store API prices are in minor units (cents), attributes are an array,
 * sorting is an orderby + order pair.
 */
function filterParams(f: ShopFilters, minorUnit: number): URLSearchParams {
  const qs = new URLSearchParams();
  const ORDER: Record<ShopFilters["orderby"], [string, string]> = {
    menu_order: ["menu_order", "asc"],
    popularity: ["popularity", "desc"],
    rating: ["rating", "desc"],
    date: ["date", "desc"],
    price: ["price", "asc"],
    "price-desc": ["price", "desc"],
  };
  const [orderby, order] = ORDER[f.orderby];
  qs.set("orderby", orderby);
  qs.set("order", order);

  // Видимость в каталоге (Product data → Catalog visibility), как у нативного магазина:
  // в каталоге — «Shop and search results» и «Shop only», в поиске — «… search results» и «Search only».
  // Store API без этого параметра отдаёт и «Hidden» товары.
  // Catalog visibility (Product data → Catalog visibility), like the native shop:
  // the catalog shows "Shop and search results" and "Shop only", search shows "… search results" and "Search only".
  // Without this parameter the Store API also returns "Hidden" products.
  qs.set("catalog_visibility", f.search ? "search" : "catalog");
  if (f.search) qs.set("search", f.search);
  if (f.category) qs.set("category", f.category); // слаг или ID — Store API понимает оба / slug or ID — Store API accepts both
  if (f.tag) qs.set("tag", f.tag);
  const k = 10 ** minorUnit;
  if (f.minPrice !== null) qs.set("min_price", String(Math.round(f.minPrice * k)));
  if (f.maxPrice !== null) qs.set("max_price", String(Math.round(f.maxPrice * k)));

  // Разные атрибуты — И (цвет И размер), значения одного атрибута — ИЛИ (синий ИЛИ красный),
  // как query_type=or в виджете WooCommerce.
  // Different attributes are AND (color AND size), values of one attribute are OR (blue OR red),
  // like query_type=or in the WooCommerce widget.
  Object.entries(f.attributes).forEach(([taxonomy, slugs], i) => {
    qs.set(`attributes[${i}][attribute]`, taxonomy);
    qs.set(`attributes[${i}][operator]`, "in");
    for (const slug of slugs) qs.append(`attributes[${i}][slug][]`, slug);
  });
  if (Object.keys(f.attributes).length) qs.set("attribute_relation", "and");

  for (const r of f.ratings) qs.append("rating[]", String(r));
  for (const s of f.stock) qs.append("stock_status[]", s);
  return qs;
}

// ── Приведение к доменным типам ──
// ── Mapping to domain types ──

function toCurrency(c: RawCurrency): Currency {
  return {
    code: c.currency_code,
    symbol: c.currency_symbol,
    minorUnit: c.currency_minor_unit,
    decimalSeparator: c.currency_decimal_separator,
    thousandSeparator: c.currency_thousand_separator,
    prefix: decodeEntities(c.currency_prefix),
    suffix: decodeEntities(c.currency_suffix),
  };
}

function toImage(img: RawImage | undefined): WpImage | null {
  if (!img?.src) return null;
  // Размеры Store API не отдаёт — карточка всё равно квадратная (fill + object-cover).
  // The Store API doesn't return sizes — the card is square anyway (fill + object-cover).
  return { url: img.src, alt: img.alt ?? "", width: null, height: null };
}

/** Тексты кнопок WooCommerce приходят по-английски — переводим по типу товара. / WooCommerce button texts come in English — we pick the text by product type. */
const BUTTON_TEXT: Record<string, string> = {
  simple: "Add to cart",
  variable: "Select options",
  grouped: "View products",
};

function toProduct(p: RawProduct): ProductSummary {
  const href = toHref(p.permalink, WP_URL).href;
  const external = p.type === "external";
  return {
    id: p.id,
    name: decodeEntities(stripTags(p.name)),
    slug: p.slug,
    href,
    type: p.type,
    onSale: p.on_sale,
    featured: p.featured ?? false,
    priceHtml: p.price_html,
    image: toImage(p.images[0]),
    // Store API отдаёт главную картинку + галерею одним массивом. 6 — хватит для превью.
    // The Store API returns the main image + gallery as one array. 6 is enough for a preview.
    images: p.images
      .slice(0, 6)
      .map(toImage)
      .filter((img): img is WpImage => img !== null),
    rating: Number(p.average_rating) || 0,
    reviewCount: p.review_count,
    inStock: p.is_in_stock,
    categories: p.categories.map((c) => ({
      id: c.id,
      name: decodeEntities(c.name),
      slug: c.slug,
      href: toHref(c.link, WP_URL).href,
    })),
    button: {
      // external: текст и ссылку задаёт владелец магазина («Купить на сайте партнёра»).
      // external: the text and link are set by the store owner ("Buy on partner site").
      text: external ? decodeEntities(p.add_to_cart.text) : (BUTTON_TEXT[p.type] ?? "Read more"),
      // Корзины пока нет → «В корзину» ведёт на страницу товара (следующий шаг — Store API Cart).
      // No cart yet → "Add to cart" leads to the product page (next step — Store API Cart).
      href: external ? p.add_to_cart.url : href,
      external,
    },
  };
}

// ── Публичные функции ──
// ── Public functions ──

export async function fetchProducts(
  filters: ShopFilters,
  page: number,
  perPage: number,
  minorUnit: number,
): Promise<ProductList> {
  const qs = filterParams(filters, minorUnit);
  qs.set("page", String(page));
  qs.set("per_page", String(perPage));
  try {
    const { data, headers } = await storeRequest<RawProduct[]>(`/products?${qs}`);
    return {
      products: data.map(toProduct),
      page,
      perPage,
      total: Number(headers.get("X-WP-Total") ?? data.length),
      totalPages: Number(headers.get("X-WP-TotalPages") ?? 1),
    };
  } catch (err) {
    // Страница за пределами (как rest_post_invalid_page_number у записей) → пустой список, дальше 404.
    // Page out of range (like rest_post_invalid_page_number for posts) → empty list, then 404.
    if (err instanceof WpRequestError && err.status === 400 && page > 1) {
      return { products: [], page, perPage, total: 0, totalPages: 0 };
    }
    throw err;
  }
}

/** Небольшие списки для виджетов: «Распродажа», «Рекомендуемые», «Лучшие по рейтингу». / Small lists for widgets: "On sale", "Featured", "Top rated". */
export async function fetchProductWidget(
  kind: "on_sale" | "featured" | "top_rated",
  limit: number,
): Promise<ProductSummary[]> {
  // Виджеты WooCommerce тоже не показывают скрытые из каталога товары. / WooCommerce widgets skip catalog-hidden products too.
  const qs = new URLSearchParams({ per_page: String(limit), catalog_visibility: "catalog" });
  if (kind === "on_sale") qs.set("on_sale", "true");
  if (kind === "featured") qs.set("featured", "true");
  if (kind === "top_rated") {
    qs.set("orderby", "rating");
    qs.set("order", "desc");
  }
  const { data } = await storeRequest<RawProduct[]>(`/products?${qs}`);
  const products = data.map((p) => toProduct({ ...p, featured: kind === "featured" }));
  // «Лучшие по рейтингу» без оценок — пустой виджет (WooCommerce тоже не показывает нулевые).
  // "Top rated" without ratings is an empty widget (WooCommerce doesn't show zero-rated ones either).
  return kind === "top_rated" ? products.filter((p) => p.rating > 0) : products;
}

export async function fetchCollectionData(
  filters: ShopFilters,
  attributeTaxonomies: string[],
  minorUnit: number,
): Promise<CollectionData> {
  const qs = filterParams(filters, minorUnit);
  // Диапазон цен — без учёта самого фильтра цены (иначе слайдер «сжимается» до выбранного).
  // The price range ignores the price filter itself (otherwise the slider "shrinks" to the selection).
  qs.delete("min_price");
  qs.delete("max_price");
  qs.delete("orderby");
  qs.delete("order");
  qs.set("calculate_price_range", "true");
  qs.set("calculate_rating_counts", "true");
  qs.set("calculate_stock_status_counts", "true");
  attributeTaxonomies.forEach((taxonomy, i) => {
    qs.set(`calculate_attribute_counts[${i}][taxonomy]`, taxonomy);
    qs.set(`calculate_attribute_counts[${i}][query_type]`, "or");
  });
  const { data } = await storeRequest<RawCollection>(`/products/collection-data?${qs}`);
  return {
    priceRange: data.price_range
      ? { min: Number(data.price_range.min_price), max: Number(data.price_range.max_price) }
      : null,
    currency: data.price_range ? toCurrency(data.price_range) : null,
    attributeCounts: Object.fromEntries((data.attribute_counts ?? []).map((a) => [a.term, a.count])),
    ratingCounts: Object.fromEntries((data.rating_counts ?? []).map((r) => [r.rating, r.count])),
    stockCounts: Object.fromEntries(
      (data.stock_status_counts ?? []).map((s) => [s.status, Number(s.count)]),
    ),
  };
}

/** Валюта магазина — из диапазона цен (в Store API нет отдельного эндпоинта настроек). / Store currency — from the price range (the Store API has no separate settings endpoint). */
export async function fetchCurrency(): Promise<Currency | null> {
  const { data } = await storeRequest<RawCollection>("/products/collection-data?calculate_price_range=true");
  return data.price_range ? toCurrency(data.price_range) : null;
}

export async function fetchCategories(): Promise<ProductCategory[]> {
  const { data } = await storeRequest<
    { id: number; name: string; slug: string; parent: number; count: number }[]
  >("/products/categories");
  return data.map((c) => ({
    id: c.id,
    name: decodeEntities(c.name),
    slug: c.slug,
    parentId: c.parent,
    count: c.count,
  }));
}

export async function fetchTags(): Promise<ProductTag[]> {
  const { data } = await storeRequest<{ id: number; name: string; slug: string; count: number }[]>(
    "/products/tags",
  );
  return data.map((t) => ({ ...t, name: decodeEntities(t.name) }));
}

/** Атрибуты со значениями (Товары → Атрибуты → «Настроить термины»). / Attributes with their values (Products → Attributes → "Configure terms"). */
export async function fetchAttributes(): Promise<ProductAttribute[]> {
  const { data } = await storeRequest<{ id: number; name: string; taxonomy: string }[]>(
    "/products/attributes",
  );
  // Значения каждого атрибута — отдельный запрос; делаем их параллельно.
  // Each attribute's values are a separate request; we run them in parallel.
  return Promise.all(
    data.map(async (a) => {
      const { data: terms } = await storeRequest<
        { id: number; name: string; slug: string; count: number }[]
      >(`/products/attributes/${a.id}/terms`);
      return {
        id: a.id,
        name: decodeEntities(a.name),
        taxonomy: a.taxonomy,
        terms: terms.map((t) => ({ ...t, name: decodeEntities(t.name) })),
      };
    }),
  );
}

export async function fetchReviews(limit: number): Promise<ProductReview[]> {
  const { data } = await storeRequest<
    {
      id: number;
      product_name: string;
      product_permalink: string;
      reviewer: string;
      rating: number;
      review: string;
    }[]
  >(`/products/reviews?per_page=${limit}&orderby=date_gmt&order=desc`);
  return data.map((r) => ({
    id: r.id,
    productName: decodeEntities(r.product_name),
    productHref: toHref(r.product_permalink, WP_URL).href,
    reviewer: r.reviewer,
    rating: r.rating,
    text: decodeEntities(stripTags(r.review)),
  }));
}

// ── Страница товара / Product page ───────────────────────────

/** Префикс URL товаров (WooCommerce → Настройки → Постоянные ссылки → «База товара»). / Product URL prefix (WooCommerce → Settings → Permalinks → "Product base"). */
export const PRODUCT_BASE = "product";

interface RawProductFull extends RawProduct {
  sku: string;
  short_description: string;
  description: string;
  prices: { price: string } & RawCurrency;
  tags: { id: number; name: string; slug: string }[];
  attributes: {
    name: string;
    taxonomy: string | null;
    has_variations: boolean;
    terms: { name: string; slug: string }[];
  }[];
  variations: { id: number; attributes: { name: string; value: string }[] }[];
  grouped_products: number[];
  stock_availability: { text: string; class: string };
  formatted_weight: string;
  formatted_dimensions: string;
  add_to_cart: RawProduct["add_to_cart"] & { minimum: number; maximum: number; multiple_of: number };
}

interface RawVariation {
  id: number;
  sku: string;
  price_html: string;
  prices: { price: string };
  is_in_stock: boolean;
  stock_availability: { text: string };
  images: RawImage[];
}

/** «N/A» от WooCommerce → null. / "N/A" from WooCommerce → null. */
const orNull = (s: string) => (s && s !== "N/A" ? decodeEntities(s) : null);

/** Есть ли товар — лёгкая проверка для Proxy (404 до рендера). / Whether a product exists — a light check for Proxy (404 before rendering). */
/** id товара по slug (для ссылки «Редактировать» в админ-баре) или null. / Product id by slug (for the admin bar "Edit" link) or null. */
export async function productIdBySlug(slug: string): Promise<number | null> {
  const { data } = await storeRequest<{ id: number }[]>(`/products?slug=${encodeURIComponent(slug)}&per_page=1`);
  return data[0]?.id ?? null;
}

export async function productExists(slug: string): Promise<boolean> {
  const { data } = await storeRequest<unknown[]>(`/products?slug=${encodeURIComponent(slug)}&per_page=1`);
  return data.length > 0;
}

/**
 * Товар целиком: сам товар + детали вариаций + товары группы + SEO Yoast.
 * Всё, что не зависит друг от друга, — параллельно (Promise.all).
 *
 * The full product: the product itself + variation details + grouped products + Yoast SEO.
 * Everything independent runs in parallel (Promise.all).
 */
export async function fetchProductDetail(
  slug: string,
  fetchSeo: (path: string) => Promise<SeoMeta>,
): Promise<ProductDetail | null> {
  const { data } = await storeRequest<RawProductFull[]>(`/products?slug=${encodeURIComponent(slug)}`);
  const p = data[0];
  if (!p) return null;
  const summary = toProduct(p);

  const [variations, grouped, seo] = await Promise.all([
    // У вариативного товара в списке только id + атрибуты; цену, фото, SKU берём у каждой вариации.
    // A variable product only lists id + attributes; price, image and SKU come from each variation.
    Promise.all(
      p.variations.map(async (v) => {
        const { data: d } = await storeRequest<RawVariation>(`/products/${v.id}`);
        return {
          id: v.id,
          attributes: Object.fromEntries(v.attributes.map((a) => [a.name, a.value])),
          priceHtml: d.price_html,
          price: Number(d.prices.price),
          sku: d.sku,
          inStock: d.is_in_stock,
          stockText: decodeEntities(stripTags(d.stock_availability.text)),
          image: toImage(d.images[0]),
        };
      }),
    ),
    p.grouped_products.length
      ? storeRequest<RawProduct[]>(`/products?include=${p.grouped_products.join(",")}&per_page=50`).then(
          ({ data: items }) => items.map(toProduct),
        )
      : Promise.resolve([]),
    fetchSeo(summary.href),
  ]);

  return {
    ...summary,
    sku: p.sku,
    shortDescription: p.short_description,
    description: p.description,
    tags: p.tags.map((t) => ({ ...t, name: decodeEntities(t.name) })),
    attributes: p.attributes.map((a) => ({
      name: decodeEntities(a.name),
      taxonomy: a.taxonomy,
      forVariations: a.has_variations && p.type === "variable",
      options: a.terms.map((t) => ({ name: decodeEntities(t.name), slug: t.slug })),
    })),
    variations,
    groupedProducts: grouped,
    stockText: decodeEntities(stripTags(p.stock_availability.text)),
    weight: orNull(p.formatted_weight),
    dimensions: orNull(p.formatted_dimensions),
    quantity: {
      min: p.add_to_cart.minimum,
      max: p.add_to_cart.maximum,
      step: p.add_to_cart.multiple_of,
    },
    price: Number(p.prices.price),
    currencyCode: p.prices.currency_code,
    currencyMinorUnit: p.prices.currency_minor_unit,
    seo,
  };
}

/** «Похожие товары» — WooCommerce сам подбирает по категориям и меткам (?related=ID). / "Related products" — WooCommerce picks them by categories and tags (?related=ID). */
export async function fetchRelatedProducts(productId: number, limit: number): Promise<ProductSummary[]> {
  try {
    const { data } = await storeRequest<RawProduct[]>(`/products?related=${productId}&per_page=${limit}&catalog_visibility=catalog`);
    return data.filter((p) => p.id !== productId).map(toProduct);
  } catch (err) {
    // Для некоторых товаров WooCommerce отвечает 404 «related product is not visible» —
    // это «похожих нет», а не сбой: блок просто не показываем.
    // For some products WooCommerce answers 404 "related product is not visible" —
    // that means "no related products", not a failure: we just hide the block.
    if (err instanceof WpRequestError && err.status === 404) return [];
    throw err;
  }
}

export async function fetchProductReviews(
  productId: number,
): Promise<ProductReviewFull[]> {
  const { data } = await storeRequest<
    {
      id: number;
      reviewer: string;
      reviewer_avatar_urls: Record<string, string>;
      rating: number;
      date_created: string;
      review: string;
      verified: boolean;
    }[]
  >(`/products/reviews?product_id=${productId}&per_page=50`);
  return data.map((r) => ({
    id: r.id,
    reviewer: r.reviewer,
    avatar: r.reviewer_avatar_urls["96"] ?? Object.values(r.reviewer_avatar_urls).at(-1) ?? null,
    rating: r.rating,
    date: r.date_created,
    html: r.review,
    verified: r.verified,
  }));
}
