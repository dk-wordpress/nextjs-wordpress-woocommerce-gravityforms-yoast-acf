import type { Metadata } from "next";

// Стили разметки WooCommerce (price_html…) — только на страницах магазина:
// CSS, импортированный из компонента, Next подключает лишь к маршрутам, где он используется.
// WooCommerce markup styles (price_html…) — only on shop pages:
// CSS imported from a component is attached by Next only to the routes where it's used.
import "@/styles/woocommerce.css";
import Link from "next/link";
import { notFound } from "next/navigation";

import { YoastBreadcrumbs } from "@/components/seo/yoast-breadcrumbs";
import { Pagination } from "@/components/site/pagination";
import { WpDataAlert } from "@/components/site/wp-data-alert";
import { pagedTitle, toMetadata } from "@/lib/seo";
import { getPage, getReadingSettings } from "@/lib/wp";
import {
  EMPTY_FILTERS,
  getCollectionData,
  getProductAttributes,
  getProductCategories,
  getProductTags,
  getProductWidget,
  getProducts,
  getRecentReviews,
  hasActiveFilters,
  parseShopFilters,
  shopHref,
  type ShopFilters,
} from "@/lib/woo";

import { MobileFilters } from "./mobile-filters";
import { ProductCard } from "./product-card";
import { ShopOrdering } from "./shop-ordering";
import { ShopSidebar } from "./shop-sidebar";

export type RawParams = Record<string, string | string[] | undefined>;

/**
 * Страница «Магазин» в WP (WooCommerce → Настройки → Товары → Страница магазина).
 *
 * The "Shop" page in WP (WooCommerce → Settings → Products → Shop page).
 */
const SHOP_PAGE_PATH = "shop";

/**
 * Метаданные каталога: SEO страницы «Магазин» из Yoast + своя canonical у /shop/page/N.
 * Отфильтрованные варианты (?filter_color=…) — noindex: это дубли каталога, как и у WooCommerce.
 *
 * Catalog metadata: SEO of the "Shop" page from Yoast + its own canonical for /shop/page/N.
 * Filtered variants (?filter_color=…) are noindex: they're catalog duplicates, as in WooCommerce.
 */
export async function shopMetadata(page: number, filters: ShopFilters): Promise<Metadata> {
  const [{ data: reading }, { data: shopPage }] = await Promise.all([
    getReadingSettings(),
    getPage({ path: SHOP_PAGE_PATH }),
  ]);
  const base = shopPage
    ? toMetadata(shopPage.seo, shopPage.title, reading.blogPublic)
    : { title: "Shop" };
  const filtered =
    hasActiveFilters(filters) || filters.orderby !== "menu_order";
  return {
    ...base,
    ...(page > 1 && {
      title: pagedTitle(base.title, page),
    }),
    alternates: { canonical: page > 1 ? `/shop/page/${page}` : "/shop" },
    ...(filtered && { robots: { index: false, follow: true } }),
  };
}

/**
 * Каталог товаров — аналог archive-product.php:
 * заголовок, количество результатов, сортировка, сетка карточек, пагинация, сайдбар с виджетами.
 * Все запросы независимы → Promise.all (параллельно), а не цепочкой await.
 *
 * Product catalog — like archive-product.php:
 * title, result count, sorting, card grid, pagination, sidebar with widgets.
 * All requests are independent → Promise.all (in parallel), not a chain of awaits.
 */
export async function ShopView({ page, filters }: { page: number; filters: ShopFilters }) {

  const [
    shopPage,
    products,
    attributes,
    categories,
    tags,
    onSale,
    topRated,
    reviews,
  ] = await Promise.all([
    getPage({ path: SHOP_PAGE_PATH }),
    getProducts(filters, page),
    getProductAttributes(),
    getProductCategories(),
    getProductTags(),
    getProductWidget("on_sale"),
    getProductWidget("top_rated"),
    getRecentReviews(),
  ]);
  // Счётчики фильтров зависят от списка атрибутов — поэтому после первого Promise.all.
  // Filter counts depend on the attribute list — hence after the first Promise.all.
  // sort(): порядок атрибутов из WP не должен влиять на ключ кэша (детерминированные аргументы).
  // sort(): the attribute order from WP must not affect the cache key (deterministic arguments).
  const collection = await getCollectionData(
    filters,
    attributes.data.map((a) => a.taxonomy).sort(),
  );

  const list = products.data;
  // /shop/page/99 — страницы нет (как 404 у WooCommerce). Без фильтров Proxy отдаёт честный 404 раньше.
  // /shop/page/99 — no such page (a 404 in WooCommerce). Without filters the Proxy returns a proper 404 earlier.
  if (page > 1 && products.ok && list.products.length === 0) notFound();

  // Сайдбар собираем один раз и кладём в два места: колонка на десктопе и шторка на мобильных.
  // We build the sidebar once and put it in two places: a column on desktop and a drawer on mobile.
  // JSX — это обычное значение: его можно положить в переменную и вставить дважды.
  // JSX is just a value: you can store it in a variable and render it twice.
  const sidebar = (
    <ShopSidebar
      filters={filters}
      collection={collection.data}
      attributes={attributes.data}
      categories={categories.data}
      tags={tags.data}
      onSale={onSale.data}
      topRated={topRated.data}
      reviews={reviews.data}
    />
  );
  const activeCount =
    Object.values(filters.attributes).flat().length +
    filters.ratings.length +
    filters.stock.length +
    [
      filters.minPrice,
      filters.maxPrice,
      filters.category,
      filters.tag,
      filters.search,
    ].filter((v) => v !== null).length;

  const title = shopPage.data?.title ?? "Shop";
  const category = categories.data.find((c) => c.slug === filters.category);
  const from = (list.page - 1) * list.perPage + 1;
  const to = from + list.products.length - 1;

  return (
    <div className="container mx-auto grid gap-8 px-4 py-8">
      <header className="grid gap-3">
        {shopPage.data && (
          <YoastBreadcrumbs schema={shopPage.data.seo.schema} />
        )}
        {(category || filters.search) && (
          <p className="text-sm font-medium tracking-wide text-muted-foreground uppercase">
            {category ? "Category" : "Search results"}
          </p>
        )}
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          {category?.name ?? (filters.search ? `«${filters.search}»` : title)}
        </h1>
      </header>

      <WpDataAlert
        results={[products, attributes, categories, collection]}
        title="Some shop data failed to load"
      />

      <div className="grid gap-10 lg:grid-cols-[16rem_minmax(0,1fr)]">
        {/* Десктоп: сайдбар слева. На мобильных он прячется в шторку «Фильтры» (см. ниже). */}
        {/* Desktop: sidebar on the left. On mobile it hides in the "Filters" drawer (see below). */}
        <div className="hidden lg:block">{sidebar}</div>

        <section aria-label="Products" className="grid content-start gap-6">
          {/* Панель над сеткой: woocommerce_result_count + woocommerce_catalog_ordering. */}
          {/* Bar above the grid: woocommerce_result_count + woocommerce_catalog_ordering. */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {list.total === 0
                ? "No products found"
                : list.total === 1
                  ? // Как в WooCommerce (result-count.php): для одного товара — своя фраза.
                    // Like WooCommerce (result-count.php): a single product gets its own phrase.
                    "Showing the single result"
                  : list.total <= list.perPage
                    ? `Showing all ${list.total} results`
                    : `Showing ${from}–${to} of ${list.total} results`}
            </p>
            <div className="flex items-center gap-2">
              <MobileFilters
                key={shopHref(filters, page)}
                activeCount={activeCount}
              >
                {sidebar}
              </MobileFilters>
              <ShopOrdering filters={filters} />
            </div>
          </div>

          {products.ok && list.products.length === 0 ? (
            // woocommerce_no_products_found
            <div className="grid justify-items-start gap-3 rounded-xl border border-dashed p-8">
              <p>No products were found matching your selection.</p>
              <Link
                href={shopHref({ ...EMPTY_FILTERS, orderby: filters.orderby })}
                className="text-sm font-medium text-primary underline-offset-4 hover:underline"
              >
                Clear filters
              </Link>
            </div>
          ) : (
            <ul className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
              {list.products.map((p, i) => (
                <li key={p.id} className="grid">
                  <ProductCard product={p} preload={i < 3} />
                </li>
              ))}
            </ul>
          )}

          <Pagination
            label="Product pagination"
            page={list.page}
            totalPages={list.totalPages}
            hrefFor={(n) => shopHref(filters, n)}
          />
        </section>
      </div>
    </div>
  );
}

/** searchParams → фильтры (для динамического маршрута с фильтрами). / searchParams → filters (for the dynamic filtered route). */
export async function filtersFrom(searchParams: Promise<RawParams>): Promise<ShopFilters> {
  return parseShopFilters(await searchParams);
}
