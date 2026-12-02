"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { navigationProgress } from "@/lib/navigation-progress";
import { shopHref, type ShopFilters } from "@/lib/woo/filters";
import { formatMoney, toMajor } from "@/lib/woo/format";
import type { Currency } from "@/lib/woo/types";

/**
 * Виджет «Фильтр по цене» (WC_Widget_Price_Filter): слайдер с двумя ручками + кнопка.
 * Границы — диапазон цен товаров с учётом остальных фильтров (collection-data).
 * Значения в minor units (тетри/копейки), шаг — 1 целая единица; в URL — целые лари, как в WooCommerce.
 *
 * The "Filter by price" widget (WC_Widget_Price_Filter): a two-thumb slider + a button.
 * Bounds are the product price range with the other filters applied (collection-data).
 * Values are in minor units (tetri/cents), step = 1 whole unit; the URL holds whole lari, as in WooCommerce.
 */
export function PriceFilter({
  filters,
  range,
  currency,
}: {
  filters: ShopFilters;
  range: { min: number; max: number };
  currency: Currency;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const unit = 10 ** currency.minorUnit;
  // Округляем границы до целых единиц наружу: 11,05 ₾ → 11 … 90 ₾.
  // Round the bounds outward to whole units: 11.05 ₾ → 11 … 90 ₾.
  const min = Math.floor(range.min / unit) * unit;
  const max = Math.ceil(range.max / unit) * unit;
  const [value, setValue] = useState<number[]>([
    filters.minPrice !== null ? filters.minPrice * unit : min,
    filters.maxPrice !== null ? filters.maxPrice * unit : max,
  ]);

  const apply = () => {
    const [from, to] = value;
    navigationProgress.start(); // router.push — сообщаем индикатору сами / router.push — we notify the progress indicator ourselves
    startTransition(() =>
      router.push(
        shopHref({
          ...filters,
          // Граница совпала с крайним значением — фильтр не нужен (чистый URL).
          // The bound equals the edge value — no filter needed (clean URL).
          minPrice: from > min ? toMajor(from, currency) : null,
          maxPrice: to < max ? toMajor(to, currency) : null,
        }),
        { scroll: false },
      ),
    );
  };

  return (
    <div className="grid gap-4">
      <Slider
        min={min}
        max={max}
        step={unit}
        value={value}
        onValueChange={(v) => setValue(Array.isArray(v) ? [...v] : [v, v])}
        aria-label="Price range"
        thumbLabels={["Minimum price", "Maximum price"]}
      />
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm tabular-nums">
          {formatMoney(value[0], currency, false)} —{" "}
          {formatMoney(value[1], currency, false)}
        </span>
        <Button
          size="sm"
          variant="outline"
          onClick={apply}
          disabled={isPending}
        >
          {isPending ? "…" : "Filter"}
        </Button>
      </div>
    </div>
  );
}
