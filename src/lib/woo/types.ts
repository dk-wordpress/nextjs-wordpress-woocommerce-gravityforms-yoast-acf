// ─────────────────────────────────────────────────────────────
// Доменные типы магазина. Как и в lib/wp/types.ts — компоненты знают только их,
// а «сырые» ответы WooCommerce Store API приводит к ним store-api.ts.
// Файл без "server-only": типы и чистые функции нужны и клиентским компонентам.
//
// Store domain types. As in lib/wp/types.ts, components only know these,
// and store-api.ts maps raw WooCommerce Store API responses to them.
// No "server-only": client components need these types and pure functions too.
// ─────────────────────────────────────────────────────────────

import type { SeoMeta, WpImage } from "@/lib/wp/types";

/** Формат валюты магазина (WooCommerce → Настройки → Общие → Валюта). / Store currency format (WooCommerce → Settings → General → Currency). */
export interface Currency {
  code: string;
  symbol: string;
  /** Знаков после запятой: цены в Store API — целые числа в «копейках» (minor units). / Decimal places: Store API prices are integers in "cents" (minor units). */
  minorUnit: number;
  decimalSeparator: string;
  thousandSeparator: string;
  prefix: string;
  suffix: string;
}

/** Тип товара WooCommerce — от него зависит кнопка («В корзину», «Выбрать опции»…). / WooCommerce product type — determines the button ("Add to cart", "Select options"…). */
// (string & {}) — трюк: любая строка допустима, но IDE всё равно подсказывает известные значения.
// (string & {}) is a trick: any string is allowed, but the IDE still suggests the known values.
export type ProductType = "simple" | "variable" | "grouped" | "external" | (string & {});

/** Товар в каталоге — то, что нужно карточке (как content-product.php). / A product in the catalog — what the card needs (like content-product.php). */
export interface ProductSummary {
  id: number;
  /** Чистый текст названия. / Plain-text name. */
  name: string;
  slug: string;
  /** Путь на фронте из пермалинка WP: "/product/hoodie". / Frontend path from the WP permalink: "/product/hoodie". */
  href: string;
  type: ProductType;
  onSale: boolean;
  featured: boolean;
  /** Готовая цена от WooCommerce (с <del>/<ins> для скидки, диапазон для вариативных). / Ready-made price HTML from WooCommerce (<del>/<ins> for sales, a range for variable products). */
  priceHtml: string;
  /** Главная картинка (= images[0]) — для мини-списков в виджетах. / Main image (= images[0]) — for mini lists in widgets. */
  image: WpImage | null;
  /** Главная + галерея товара (до 6) — для карусели в карточке. / Main image + product gallery (up to 6) — for the card carousel. */
  images: WpImage[];
  /** Средняя оценка 0–5 и число отзывов. / Average rating 0–5 and review count. */
  rating: number;
  reviewCount: number;
  inStock: boolean;
  categories: { id: number; name: string; slug: string; href: string }[];
  /** Кнопка в карточке. external — партнёрская ссылка на чужой сайт. / Card button. external — an affiliate link to another site. */
  button: { text: string; href: string; external: boolean };
}

/** Страница каталога + сколько всего (для «Показано 1–12 из 18» и пагинации). / A catalog page + totals (for "Showing 1–12 of 18 results" and pagination). */
export interface ProductList {
  products: ProductSummary[];
  page: number;
  perPage: number;
  total: number;
  totalPages: number;
}

/** Категория товаров (product_cat) — для виджета «Категории товаров». / Product category (product_cat) — for the "Product Categories" widget. */
export interface ProductCategory {
  id: number;
  name: string;
  slug: string;
  parentId: number;
  count: number;
}

/** Глобальный атрибут (Товары → Атрибуты): pa_color, pa_size. / Global attribute (Products → Attributes): pa_color, pa_size. */
export interface ProductAttribute {
  id: number;
  name: string;
  /** "pa_color" */
  taxonomy: string;
  terms: { id: number; name: string; slug: string; count: number }[];
}

export interface ProductTag {
  id: number;
  name: string;
  slug: string;
  count: number;
}

/**
 * Данные для фильтров с учётом уже выбранных фильтров — как считает layered nav в WooCommerce.
 * (Эндпоинт /products/collection-data.)
 *
 * Filter data that accounts for already selected filters — as WooCommerce layered nav counts it.
 * (The /products/collection-data endpoint.)
 */
export interface CollectionData {
  /** Диапазон цен в minor units; null — товаров нет. / Price range in minor units; null — no products. */
  priceRange: { min: number; max: number } | null;
  currency: Currency | null;
  /** termId → сколько товаров. / termId → product count. */
  attributeCounts: Record<number, number>;
  /** Оценка (1–5) → сколько товаров. / Rating (1–5) → product count. */
  ratingCounts: Record<number, number>;
  stockCounts: Partial<Record<StockStatus, number>>;
}

export type StockStatus = "instock" | "outofstock" | "onbackorder";

/** Отзыв о товаре — для виджета «Последние отзывы». / A product review — for the "Recent Reviews" widget. */
export interface ProductReview {
  id: number;
  productName: string;
  productHref: string;
  reviewer: string;
  rating: number;
  text: string;
}

// ── Страница товара (single-product.php) / Product page ──────

/** Атрибут на странице товара: таблица «Детали» и (если for variations) выбор вариации. / An attribute on the product page: the "Additional information" table and (if used for variations) variation choice. */
export interface ProductDetailAttribute {
  name: string;
  /** "pa_color" для глобальных; null — «свой» атрибут товара (Logo: Yes/No). / "pa_color" for global ones; null — a custom product attribute (Logo: Yes/No). */
  taxonomy: string | null;
  /** Используется для вариаций — тогда покупатель выбирает значение. / Used for variations — then the customer picks a value. */
  forVariations: boolean;
  options: { name: string; slug: string }[];
}

/** Вариация (конкретный цвет + размер) — со своими ценой, фото, артикулом, наличием. / A variation (a specific color + size) — with its own price, image, SKU and stock. */
export interface ProductVariation {
  id: number;
  /** Имя атрибута → slug значения; "" — «любое значение» (так бывает в WooCommerce). / Attribute name → value slug; "" — "any value" (this happens in WooCommerce). */
  attributes: Record<string, string>;
  priceHtml: string;
  /** Цена в minor units — для JSON-LD. / Price in minor units — for JSON-LD. */
  price: number;
  sku: string;
  inStock: boolean;
  stockText: string;
  image: WpImage | null;
}

export interface ProductDetail extends ProductSummary {
  sku: string;
  /** HTML короткого описания (excerpt товара) и полного (вкладка «Описание»). / HTML of the short description (product excerpt) and the full one ("Description" tab). */
  shortDescription: string;
  description: string;
  tags: { id: number; name: string; slug: string }[];
  attributes: ProductDetailAttribute[];
  variations: ProductVariation[];
  /** Для сгруппированного товара — его товары. / For a grouped product — its child products. */
  groupedProducts: ProductSummary[];
  /** «В наличии: 5», «Нет в наличии» — текст WooCommerce (может быть пустым). / "5 in stock", "Out of stock" — WooCommerce text (may be empty). */
  stockText: string;
  weight: string | null;
  dimensions: string | null;
  /** Ограничения количества при добавлении в корзину. / Quantity limits when adding to cart. */
  quantity: { min: number; max: number; step: number };
  /** Цена в minor units и валюта — для разметки schema.org Product. / Price in minor units and currency — for schema.org Product markup. */
  price: number;
  currencyCode: string;
  currencyMinorUnit: number;
  seo: SeoMeta;
}

/** Отзыв на странице товара (вкладка «Отзывы»). / A review on the product page ("Reviews" tab). */
export interface ProductReviewFull {
  id: number;
  reviewer: string;
  avatar: string | null;
  rating: number;
  date: string;
  /** HTML текста отзыва. / Review text HTML. */
  html: string;
  verified: boolean;
}
