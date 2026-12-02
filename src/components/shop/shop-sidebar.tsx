import { CheckIcon, XIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";
import {
  EMPTY_FILTERS,
  STOCK_LABELS,
  hasActiveFilters,
  shopHref,
  toggle,
  type ShopFilters,
} from "@/lib/woo/filters";
import { formatMoney } from "@/lib/woo/format";
import type {
  CollectionData,
  Currency,
  ProductAttribute,
  ProductCategory,
  ProductReview,
  ProductSummary,
  ProductTag,
  StockStatus,
} from "@/lib/woo/types";

import { PriceFilter } from "./price-filter";
import { StarRating } from "./star-rating";

/**
 * Сайдбар магазина — стандартные виджеты WooCommerce (Внешний вид → Виджеты):
 *   Поиск товаров · Активные фильтры · Фильтр по цене · Фильтр по атрибуту (на каждый атрибут)
 *   · Фильтр по рейтингу · Наличие · Категории товаров · Облако меток · Товары (распродажа)
 *   · Лучшие по рейтингу · Последние отзывы.
 * Фильтры — обычные ссылки с параметрами в URL (как layered nav): работают без JS,
 * их можно открыть в новой вкладке и прислать другу. Пустые виджеты не выводим, как WooCommerce.
 * Виджет «Корзина» появится вместе с корзиной (Store API Cart).
 *
 * Shop sidebar — the standard WooCommerce widgets (Appearance → Widgets):
 *   Product search · Active filters · Filter by price · Filter by attribute (one per attribute)
 *   · Filter by rating · Stock status · Product categories · Product tag cloud · Products (on sale)
 *   · Top rated products · Recent reviews.
 * Filters are plain links with URL params (like layered nav): they work without JS,
 * can be opened in a new tab and sent to a friend. Empty widgets are not rendered, as in WooCommerce.
 * The "Cart" widget will arrive together with the cart (Store API Cart).
 * Нет "use client" → серверный компонент; клиентские тут только PriceFilter и т.п. «островки».
 * No "use client" → a server component; only PriceFilter and similar are client-side "islands".
 */
export function ShopSidebar({
  filters,
  collection,
  attributes,
  categories,
  tags,
  onSale,
  topRated,
  reviews,
}: {
  filters: ShopFilters;
  collection: CollectionData;
  attributes: ProductAttribute[];
  categories: ProductCategory[];
  tags: ProductTag[];
  onSale: ProductSummary[];
  topRated: ProductSummary[];
  reviews: ProductReview[];
}) {
  const ratings = [5, 4, 3, 2, 1].filter(
    (r) => (collection.ratingCounts[r] ?? 0) > 0 || filters.ratings.includes(r),
  );
  const stock = (Object.keys(STOCK_LABELS) as StockStatus[]).filter(
    (s) => (collection.stockCounts[s] ?? 0) > 0 || filters.stock.includes(s),
  );

  return (
    <aside
      aria-label="Shop filters and widgets"
      className="grid content-start gap-8"
    >
      <Widget title="Search products">
        {/* Форма как у WooCommerce: GET на каталог с ?s= — остальные фильтры сбрасываются. */}
        {/* A form like WooCommerce's: GET to the catalog with ?s= — other filters are reset. */}
        <form action="/shop" role="search" className="flex gap-2">
          {/* label вокруг input вместо id: сайдбар бывает в DOM дважды (колонка + шторка). */}
          {/* label wraps the input instead of using an id: the sidebar can be in the DOM twice (column + drawer). */}
          <label className="w-full">
            <span className="sr-only">Search for:</span>
            <input
              name="s"
              type="search"
              defaultValue={filters.search ?? ""}
              placeholder="Search products…"
              className="h-9 w-full min-w-0 rounded-md border bg-transparent px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </label>
        </form>
      </Widget>

      {hasActiveFilters(filters) && (
        <Widget title="Active filters">
          <ActiveFilters
            filters={filters}
            attributes={attributes}
            categories={categories}
            currency={collection.currency}
          />
        </Widget>
      )}

      {collection.priceRange &&
        collection.currency &&
        collection.priceRange.max > collection.priceRange.min && (
          <Widget title="Filter by price">
            {/* key: сменились фильтры цены в URL (сброс, ссылка) — пересоздать слайдер с новыми значениями. */}
            {/* key: price filters in the URL changed (reset, link) — re-create the slider with the new values. */}
            <PriceFilter
              key={`${filters.minPrice}-${filters.maxPrice}`}
              filters={filters}
              range={collection.priceRange}
              currency={collection.currency}
            />
          </Widget>
        )}

      {attributes.map((attr) => (
        <AttributeFilter
          key={attr.id}
          attribute={attr}
          filters={filters}
          counts={collection.attributeCounts}
        />
      ))}

      {ratings.length > 0 && (
        <Widget title="Filter by rating">
          <ul className="grid gap-1">
            {ratings.map((r) => (
              <FilterLink
                key={r}
                href={shopHref({
                  ...filters,
                  ratings: toggle(filters.ratings, r),
                })}
                active={filters.ratings.includes(r)}
                count={collection.ratingCounts[r] ?? 0}
              >
                <StarRating rating={r} />
                <span className="sr-only">{r} out of 5</span>
              </FilterLink>
            ))}
          </ul>
        </Widget>
      )}

      {stock.length > 0 && (
        <Widget title="Stock status">
          <ul className="grid gap-1">
            {stock.map((s) => (
              <FilterLink
                key={s}
                href={shopHref({ ...filters, stock: toggle(filters.stock, s) })}
                active={filters.stock.includes(s)}
                count={collection.stockCounts[s] ?? 0}
              >
                {STOCK_LABELS[s]}
              </FilterLink>
            ))}
          </ul>
        </Widget>
      )}

      {categories.length > 0 && (
        <Widget title="Product categories">
          <CategoryTree items={categories} parentId={0} filters={filters} />
        </Widget>
      )}

      {tags.length > 0 && (
        <Widget title="Product tags">
          <ul className="flex flex-wrap gap-1.5">
            {tags.map((t) => (
              <li key={t.id}>
                <Link
                  href={shopHref({
                    ...EMPTY_FILTERS,
                    orderby: filters.orderby,
                    tag: filters.tag === t.slug ? null : t.slug,
                  })}
                  className="rounded-full border px-2.5 py-0.5 text-xs transition-colors hover:border-primary hover:text-primary"
                >
                  {t.name}
                </Link>
              </li>
            ))}
          </ul>
        </Widget>
      )}

      {onSale.length > 0 && (
        <Widget title="On sale">
          <ProductMiniList products={onSale} />
        </Widget>
      )}

      {topRated.length > 0 && (
        <Widget title="Top rated products">
          <ProductMiniList products={topRated} showRating />
        </Widget>
      )}

      {reviews.length > 0 && (
        <Widget title="Recent reviews">
          <ul className="grid gap-3">
            {reviews.map((r) => (
              <li key={r.id} className="grid gap-1 text-sm">
                <Link
                  href={r.productHref}
                  className="font-medium hover:underline"
                >
                  {r.productName}
                </Link>
                <StarRating rating={r.rating} />
                <span className="text-xs text-muted-foreground">
                  by {r.reviewer}
                </span>
              </li>
            ))}
          </ul>
        </Widget>
      )}
    </aside>
  );
}

function Widget({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-3">
      <h2 className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">
        {title}
      </h2>
      {children}
    </section>
  );
}

/**
 * Строка фильтра: галочка, подпись, счётчик. aria-current — для выбранных.
 *
 * A filter row: checkbox, label, count. aria-current marks selected ones.
 */
function FilterLink({
  href,
  active,
  count,
  children,
}: {
  href: string;
  active: boolean;
  count: number;
  children: ReactNode;
}) {
  return (
    <li>
      <Link
        href={href}
        scroll={false}
        // nofollow — как у WooCommerce: комбинации фильтров не для поисковиков.
        // nofollow — like WooCommerce: filter combinations are not for search engines.
        rel="nofollow"
        aria-current={active ? "true" : undefined}
        className="flex items-center gap-2 rounded-md px-2 py-1 text-sm transition-colors hover:bg-muted"
      >
        <span
          className={cn(
            "grid size-4 shrink-0 place-items-center rounded-[4px] border",
            active && "border-primary bg-primary text-primary-foreground",
          )}
        >
          {active && <CheckIcon className="size-3" />}
        </span>
        <span className="flex min-w-0 flex-1 items-center gap-2 truncate">
          {children}
        </span>
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
          {count}
        </span>
      </Link>
    </li>
  );
}

/**
 * «Фильтр товаров по атрибуту» (WC_Widget_Layered_Nav) для одного атрибута.
 * Значения с нулём товаров прячем (кроме уже выбранных) — как WooCommerce.
 * Для цвета рисуем кружок: слаг значения ("blue") — валидный CSS-цвет.
 *
 * "Filter products by attribute" (WC_Widget_Layered_Nav) for a single attribute.
 * Values with zero products are hidden (except already selected ones) — as in WooCommerce.
 * For color we draw a swatch: the value slug ("blue") is a valid CSS color.
 */
function AttributeFilter({
  attribute,
  filters,
  counts,
}: {
  attribute: ProductAttribute;
  filters: ShopFilters;
  counts: Record<number, number>;
}) {
  const selected = filters.attributes[attribute.taxonomy] ?? [];
  const terms = attribute.terms.filter(
    (t) => (counts[t.id] ?? 0) > 0 || selected.includes(t.slug),
  );
  if (terms.length === 0) return null;
  const isColor = attribute.taxonomy === "pa_color";

  return (
    <Widget title={`Filter by ${attribute.name}`}>
      <ul className="grid gap-1">
        {terms.map((t) => (
          <FilterLink
            key={t.id}
            href={shopHref({
              ...filters,
              attributes: {
                ...filters.attributes,
                [attribute.taxonomy]: toggle(selected, t.slug),
              },
            })}
            active={selected.includes(t.slug)}
            count={counts[t.id] ?? 0}
          >
            {isColor && (
              <span
                aria-hidden
                className="size-3.5 shrink-0 rounded-full border"
                style={{ background: t.slug }}
              />
            )}
            {t.name}
          </FilterLink>
        ))}
      </ul>
    </Widget>
  );
}

/**
 * Выбранные фильтры плашками с крестиком — WC_Widget_Layered_Nav_Filters.
 *
 * Selected filters as chips with an × — WC_Widget_Layered_Nav_Filters.
 */
function ActiveFilters({
  filters,
  attributes,
  categories,
  currency,
}: {
  filters: ShopFilters;
  attributes: ProductAttribute[];
  categories: ProductCategory[];
  currency: Currency | null;
}) {
  // Цена в URL — в целых единицах; для плашки форматируем как wc_price: «от 22 ₾».
  // Price in the URL is in whole units; for the chip we format it like wc_price: "Min 22 ₾".
  const money = (major: number) =>
    currency
      ? formatMoney(major * 10 ** currency.minorUnit, currency, false)
      : String(major);
  const chips: { label: string; href: string }[] = [];
  if (filters.search)
    chips.push({
      label: `«${filters.search}»`,
      href: shopHref({ ...filters, search: null }),
    });
  if (filters.tag) {
    chips.push({
      label: `#${filters.tag}`,
      href: shopHref({ ...filters, tag: null }),
    });
  }
  if (filters.category) {
    const name =
      categories.find((c) => c.slug === filters.category)?.name ??
      filters.category;
    chips.push({ label: name, href: shopHref({ ...filters, category: null }) });
  }
  for (const [taxonomy, slugs] of Object.entries(filters.attributes)) {
    const attr = attributes.find((a) => a.taxonomy === taxonomy);
    for (const slug of slugs) {
      const name = attr?.terms.find((t) => t.slug === slug)?.name ?? slug;
      chips.push({
        label: `${attr?.name ?? taxonomy}: ${name}`,
        href: shopHref({
          ...filters,
          attributes: {
            ...filters.attributes,
            [taxonomy]: toggle(slugs, slug),
          },
        }),
      });
    }
  }
  if (filters.minPrice !== null)
    chips.push({
      label: `Min ${money(filters.minPrice)}`,
      href: shopHref({ ...filters, minPrice: null }),
    });
  if (filters.maxPrice !== null)
    chips.push({
      label: `Max ${money(filters.maxPrice)}`,
      href: shopHref({ ...filters, maxPrice: null }),
    });
  for (const r of filters.ratings)
    chips.push({
      label: `Rated ${r}★`,
      href: shopHref({ ...filters, ratings: toggle(filters.ratings, r) }),
    });
  for (const s of filters.stock)
    chips.push({
      label: STOCK_LABELS[s],
      href: shopHref({ ...filters, stock: toggle(filters.stock, s) }),
    });

  return (
    <div className="grid gap-3">
      <ul className="flex flex-wrap gap-1.5">
        {chips.map((c) => (
          <li key={c.href + c.label}>
            <Link
              href={c.href}
              scroll={false}
              rel="nofollow"
              className="inline-flex items-center gap-1 rounded-full bg-primary/10 py-0.5 pr-1.5 pl-2.5 text-xs font-medium text-primary transition-colors hover:bg-primary hover:text-primary-foreground"
            >
              {c.label}
              <XIcon className="size-3" aria-label="remove" />
            </Link>
          </li>
        ))}
      </ul>
      <Link
        href={shopHref({ ...EMPTY_FILTERS, orderby: filters.orderby })}
        className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
      >
        Clear all filters
      </Link>
    </div>
  );
}

/**
 * «Категории товаров» деревом с числом товаров (WC_Widget_Product_Categories).
 *
 * "Product categories" as a tree with product counts (WC_Widget_Product_Categories).
 */
function CategoryTree({
  items,
  parentId,
  filters,
}: {
  items: ProductCategory[];
  parentId: number;
  filters: ShopFilters;
}) {
  const level = items.filter((c) => c.parentId === parentId);
  if (level.length === 0) return null;
  return (
    <ul
      className={
        parentId === 0
          ? "grid gap-0.5"
          : "mt-0.5 ml-3 grid gap-0.5 border-l pl-3"
      }
    >
      {level.map((cat) => {
        const active = filters.category === cat.slug;
        return (
          <li key={cat.id}>
            <Link
              href={shopHref({
                ...EMPTY_FILTERS,
                orderby: filters.orderby,
                category: active ? null : cat.slug,
              })}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center justify-between gap-2 rounded-md px-2 py-1 text-sm transition-colors hover:bg-muted",
                active && "bg-muted font-semibold",
              )}
            >
              <span className="truncate">{cat.name}</span>
              <span className="shrink-0 rounded-full bg-muted px-1.5 text-xs text-muted-foreground tabular-nums">
                {cat.count}
              </span>
            </Link>
            <CategoryTree items={items} parentId={cat.id} filters={filters} />
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Компактный список товаров (WC_Widget_Products / WC_Widget_Top_Rated_Products).
 *
 * A compact product list (WC_Widget_Products / WC_Widget_Top_Rated_Products).
 */
function ProductMiniList({
  products,
  showRating,
}: {
  products: ProductSummary[];
  showRating?: boolean;
}) {
  return (
    <ul className="grid gap-3">
      {products.map((p) => (
        <li key={p.id}>
          <Link href={p.href} className="group flex items-center gap-3">
            <span className="relative size-14 shrink-0 overflow-hidden rounded-md bg-muted">
              {p.image && (
                <Image
                  src={p.image.url}
                  alt=""
                  fill
                  sizes="56px"
                  className="object-cover transition group-hover:scale-105"
                />
              )}
            </span>
            <span className="grid min-w-0 gap-0.5">
              <span className="truncate text-sm font-medium group-hover:underline">
                {p.name}
              </span>
              {showRating && <StarRating rating={p.rating} />}
              <span
                className="woo-price text-sm"
                dangerouslySetInnerHTML={{ __html: p.priceHtml }}
              />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
