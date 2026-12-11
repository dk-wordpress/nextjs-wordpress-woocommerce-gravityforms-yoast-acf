import { describe, expect, it } from "vitest";

import { EMPTY_FILTERS, hasActiveFilters, isFilteredShopQuery, parseShopFilters, shopHref, toggle } from "@/lib/woo/filters";
import { formatMoney } from "@/lib/woo/format";
import type { Currency } from "@/lib/woo/types";

describe("parseShopFilters", () => {
  it("parses params like WooCommerce does", () => {
    const f = parseShopFilters({
      filter_color: "blue,red",
      min_price: "10",
      max_price: "abc",
      rating_filter: "4,5,9",
      stock_status: "instock,bogus",
      orderby: "price-desc",
      product_cat: "hoodies",
      s: "  logo ",
    });
    expect(f).toMatchObject({
      attributes: { pa_color: ["blue", "red"] },
      minPrice: 10,
      maxPrice: null,
      ratings: [4, 5],
      stock: ["instock"],
      orderby: "price-desc",
      category: "hoodies",
      search: "logo",
    });
  });
  it("junk in orderby → default order", () => {
    expect(parseShopFilters({ orderby: "drop table" }).orderby).toBe("menu_order");
  });
});

describe("shopHref", () => {
  it("empty filters → /shop, page 2 → /shop/page/2", () => {
    expect(shopHref(EMPTY_FILTERS)).toBe("/shop");
    expect(shopHref(EMPTY_FILTERS, 2)).toBe("/shop/page/2");
  });
  it("round trip: parse(href) yields the same filters, commas are not encoded", () => {
    const f = { ...EMPTY_FILTERS, attributes: { pa_size: ["m", "l"] }, ratings: [5], tag: "sale" };
    const href = shopHref(f);
    expect(href).toBe("/shop?product_tag=sale&filter_size=m,l&rating_filter=5");
    const params = Object.fromEntries(new URL(href, "http://x").searchParams);
    expect(parseShopFilters(params)).toEqual(f);
  });
  it("hasActiveFilters does not count sorting as a filter", () => {
    expect(hasActiveFilters({ ...EMPTY_FILTERS, orderby: "price" })).toBe(false);
    expect(hasActiveFilters({ ...EMPTY_FILTERS, search: "x" })).toBe(true);
  });
  it("toggle", () => {
    expect(toggle([1, 2], 2)).toEqual([1]);
    expect(toggle([1], 2)).toEqual([1, 2]);
  });
});

describe("formatMoney", () => {
  const gel: Currency = {
    code: "GEL",
    symbol: "₾",
    minorUnit: 2,
    decimalSeparator: ",",
    thousandSeparator: " ",
    prefix: "",
    suffix: " ₾",
  };
  it("like wc_price(): separators and symbol position from settings", () => {
    expect(formatMoney(150000, gel)).toBe("1 500,00 ₾");
    expect(formatMoney(150000, gel, false)).toBe("1 500 ₾");
    expect(formatMoney(999, { ...gel, prefix: "$", suffix: "", decimalSeparator: "." })).toBe("$9.99");
  });
});

describe("isFilteredShopQuery", () => {
  const q = (s: string) => new URLSearchParams(s);
  it("bare catalog and junk stay static / голый каталог и мусор — статичная версия", () => {
    expect(isFilteredShopQuery(q(""))).toBe(false);
    expect(isFilteredShopQuery(q("utm_source=x&_rsc=abc"))).toBe(false);
    expect(isFilteredShopQuery(q("orderby=junk&min_price=abc"))).toBe(false);
    expect(isFilteredShopQuery(q("orderby=menu_order"))).toBe(false);
  });
  it("filters and sorting go to the dynamic route / фильтры и сортировка — динамический маршрут", () => {
    expect(isFilteredShopQuery(q("filter_color=blue"))).toBe(true);
    expect(isFilteredShopQuery(q("orderby=price"))).toBe(true);
    expect(isFilteredShopQuery(q("product_cat=hoodies"))).toBe(true);
    expect(isFilteredShopQuery(q("s=logo"))).toBe(true);
    expect(isFilteredShopQuery(q("min_price=10"))).toBe(true);
  });
  it("attribute order doesn't change the filters / порядок атрибутов не меняет фильтры", () => {
    const a = parseShopFilters({ filter_size: "m", filter_color: "blue" });
    const b = parseShopFilters({ filter_color: "blue", filter_size: "m" });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});
