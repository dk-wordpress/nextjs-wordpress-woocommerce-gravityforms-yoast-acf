"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { navigationProgress } from "@/lib/navigation-progress";
import {
  ORDERBY_OPTIONS,
  shopHref,
  type Orderby,
  type ShopFilters,
} from "@/lib/woo/filters";

/**
 * Сортировка каталога — аналог woocommerce_catalog_ordering().
 * В WooCommerce это <form method="get"> с onchange="submit()"; у нас — router.push
 * на новый URL (без перезагрузки). useTransition даёт isPending — затемняем, пока грузится.
 *
 * Catalog sorting — like woocommerce_catalog_ordering().
 * In WooCommerce it is a <form method="get"> with onchange="submit()"; here we router.push
 * to a new URL (no full reload). useTransition gives isPending — we dim the select while loading.
 */
export function ShopOrdering({ filters }: { filters: ShopFilters }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  return (
    <label className="flex items-center gap-2 text-sm">
      {/* На узких экранах подпись только для скринридеров — иначе ряд не помещается. */}
      {/* On narrow screens the label is screen-reader only — otherwise the row doesn't fit. */}
      <span className="sr-only text-muted-foreground sm:not-sr-only">
        Sort by:
      </span>
      <select
        value={filters.orderby}
        disabled={isPending}
        onChange={(e) => {
          // router.push не кликает по <a> — о начале перехода сообщаем индикатору сами.
          // router.push doesn't click an <a> — we tell the progress indicator about the navigation ourselves.
          navigationProgress.start();
          startTransition(() =>
            // Смена сортировки — снова с первой страницы, как в WooCommerce.
            // Changing the sort order goes back to page one, as in WooCommerce.
            router.push(
              shopHref({ ...filters, orderby: e.target.value as Orderby }),
              { scroll: false },
            ),
          );
        }}
        className="h-9 rounded-md border bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
      >
        {/* key — React должен различать элементы списка между рендерами.
            key lets React tell list items apart between renders. */}
        {Object.entries(ORDERBY_OPTIONS).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
}
