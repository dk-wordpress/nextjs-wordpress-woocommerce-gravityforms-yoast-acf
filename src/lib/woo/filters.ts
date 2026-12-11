// ─────────────────────────────────────────────────────────────
// Фильтры каталога ⇄ URL. Имена параметров — как в классическом WooCommerce
// (виджеты layered nav), чтобы старые ссылки и закладки работали:
//   ?orderby=price  ?min_price=10&max_price=50  ?filter_color=blue,red
//   ?rating_filter=4,5  ?stock_status=instock  ?product_cat=hoodies  ?s=…
// Чистые функции без "server-only" — их используют и серверные виджеты, и клиентская сортировка.
//
// Catalog filters ⇄ URL. Parameter names are the same as in classic WooCommerce
// (layered nav widgets), so old links and bookmarks keep working.
// Pure functions without "server-only" — used by both server widgets and client-side sorting.
// ─────────────────────────────────────────────────────────────

import type { StockStatus } from "./types";

/** Сортировка каталога — значения как у woocommerce_catalog_ordering. / Catalog sorting — values as in woocommerce_catalog_ordering. */
export const ORDERBY_OPTIONS = {
  menu_order: "Default sorting",
  popularity: "Sort by popularity",
  rating: "Sort by average rating",
  date: "Sort by latest",
  price: "Sort by price: low to high",
  "price-desc": "Sort by price: high to low",
} as const;
// keyof typeof — тип-объединение ключей объекта: "menu_order" | "popularity" | …
// keyof typeof — a union of the object's keys: "menu_order" | "popularity" | …
export type Orderby = keyof typeof ORDERBY_OPTIONS;

export const STOCK_LABELS: Record<StockStatus, string> = {
  instock: "In stock",
  outofstock: "Out of stock",
  onbackorder: "On backorder",
};

export interface ShopFilters {
  orderby: Orderby;
  /** Цены в URL — в обычных единицах (рубли/лари), как в WooCommerce. / URL prices are in major units (rubles/lari), as in WooCommerce. */
  minPrice: number | null;
  maxPrice: number | null;
  /** "pa_color" → ["blue","red"] (filter_color в URL — без префикса pa_). / (filter_color in the URL has no pa_ prefix). */
  attributes: Record<string, string[]>;
  ratings: number[];
  stock: StockStatus[];
  /** Слаг категории (product_cat). / Category slug (product_cat). */
  category: string | null;
  /** Слаг метки (product_tag). / Tag slug (product_tag). */
  tag: string | null;
  search: string | null;
}

export const EMPTY_FILTERS: ShopFilters = {
  orderby: "menu_order",
  minPrice: null,
  maxPrice: null,
  attributes: {},
  ratings: [],
  stock: [],
  category: null,
  tag: null,
  search: null,
};

type RawParams = Record<string, string | string[] | undefined>;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const list = (v: string | string[] | undefined) =>
  first(v)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
const price = (v: string | string[] | undefined) => {
  const n = Number(first(v));
  return first(v) !== "" && Number.isFinite(n) && n >= 0 ? n : null;
};

/** searchParams страницы → фильтры. Мусор в URL просто игнорируем (как WP). / Page searchParams → filters. Junk in the URL is simply ignored (like WP). */
export function parseShopFilters(params: RawParams): ShopFilters {
  const attributes: Record<string, string[]> = {};
  // Ключи по алфавиту: ?filter_a&filter_b и ?filter_b&filter_a — один и тот же объект,
  // а значит один ключ 'use cache' (иначе Next ругается на «Unexpected cache miss» при пререндере).
  // Keys sorted: ?filter_a&filter_b and ?filter_b&filter_a give the same object,
  // hence the same 'use cache' key (otherwise Next reports "Unexpected cache miss" during prerender).
  for (const [key, value] of Object.entries(params).sort(([a], [b]) => a.localeCompare(b))) {
    // filter_color=blue,red → pa_color: [blue, red]
    const m = key.match(/^filter_([a-z0-9_-]+)$/);
    if (m && m[1] !== "stock_status") {
      const slugs = list(value);
      if (slugs.length) attributes[`pa_${m[1]}`] = slugs;
    }
  }
  const orderby = first(params.orderby);
  return {
    orderby: orderby in ORDERBY_OPTIONS ? (orderby as Orderby) : "menu_order",
    minPrice: price(params.min_price),
    maxPrice: price(params.max_price),
    attributes,
    ratings: list(params.rating_filter)
      .map(Number)
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= 5),
    stock: list(params.stock_status).filter((s): s is StockStatus => s in STOCK_LABELS),
    category: first(params.product_cat) || null,
    tag: first(params.product_tag) || null,
    search: first(params.s).trim() || null,
  };
}

/**
 * Отличается ли каталог по этому query от «голого» /shop (фильтр или своя сортировка).
 * Нужно Proxy: «голый» каталог — статичная страница из кэша CDN, а с фильтрами — отдельный
 * динамический маршрут (он читает searchParams). Мусор вроде ?utm_source или ?orderby=junk
 * каталог не меняет — такие адреса тоже идут в статичную версию.
 *
 * Whether this query makes the catalog differ from the bare /shop (a filter or a custom sort).
 * Used by the Proxy: the bare catalog is a static page from the CDN cache, the filtered one is a separate
 * dynamic route (it reads searchParams). Junk like ?utm_source or ?orderby=junk doesn't change
 * the catalog — such URLs also go to the static version.
 */
export function isFilteredShopQuery(query: URLSearchParams): boolean {
  const params: Record<string, string> = {};
  for (const [key, value] of query) params[key] ??= value;
  const f = parseShopFilters(params);
  return hasActiveFilters(f) || f.orderby !== "menu_order";
}

/** Есть ли хоть один фильтр (сортировка не считается). / Whether any filter is set (sorting doesn't count). */
export function hasActiveFilters(f: ShopFilters): boolean {
  return (
    f.minPrice !== null ||
    f.maxPrice !== null ||
    Object.keys(f.attributes).length > 0 ||
    f.ratings.length > 0 ||
    f.stock.length > 0 ||
    f.category !== null ||
    f.tag !== null ||
    f.search !== null
  );
}

/**
 * Фильтры → URL каталога. Любой фильтр сбрасывает пагинацию на первую страницу
 * (как в WooCommerce: на 5-й странице после фильтра товаров может уже не быть).
 *
 * Filters → catalog URL. Any filter resets pagination to the first page
 * (as in WooCommerce: page 5 may have no products after filtering).
 */
export function shopHref(f: ShopFilters, page = 1): string {
  const qs = new URLSearchParams();
  if (f.search) qs.set("s", f.search);
  if (f.category) qs.set("product_cat", f.category);
  if (f.tag) qs.set("product_tag", f.tag);
  for (const [taxonomy, slugs] of Object.entries(f.attributes)) {
    if (slugs.length) qs.set(`filter_${taxonomy.replace(/^pa_/, "")}`, slugs.join(","));
  }
  if (f.minPrice !== null) qs.set("min_price", String(f.minPrice));
  if (f.maxPrice !== null) qs.set("max_price", String(f.maxPrice));
  if (f.ratings.length) qs.set("rating_filter", f.ratings.join(","));
  if (f.stock.length) qs.set("stock_status", f.stock.join(","));
  if (f.orderby !== "menu_order") qs.set("orderby", f.orderby);
  const path = page > 1 ? `/shop/page/${page}` : "/shop";
  const query = qs.toString();
  // URLSearchParams кодирует запятую как %2C — возвращаем читаемый вид, как у WooCommerce.
  // URLSearchParams encodes the comma as %2C — we restore the readable form, like WooCommerce.
  return query ? `${path}?${query.replace(/%2C/g, ",")}` : path;
}

/** Переключить значение в списке: есть — убрать, нет — добавить. / Toggle a value in a list: remove if present, add if not. */
export function toggle<T>(values: T[], value: T): T[] {
  return values.includes(value) ? values.filter((v) => v !== value) : [...values, value];
}
