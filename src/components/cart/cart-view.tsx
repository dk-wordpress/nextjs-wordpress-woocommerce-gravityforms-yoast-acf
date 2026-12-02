// Стили разметки WooCommerce — только на страницах магазина.
// WooCommerce markup styles — only on shop pages.
import "@/styles/woocommerce.css";

import { ShoppingBagIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getCart, type Cart } from "@/lib/woo/cart";
import { formatMoney } from "@/lib/woo/format";
import { WpRequestError } from "@/lib/wp/errors";

import { CartItemControls } from "./cart-item-controls";
import { ShippingRates } from "@/components/checkout/shipping-rates";
import { getCheckoutSettings } from "@/lib/woo/checkout";

import { CouponForm } from "./coupon-form";

/**
 * Страница корзины — аналог cart.php + cart-totals.php WooCommerce.
 * Данные персональные (по cookie с токеном), поэтому без кэша и внутри <Suspense>.
 *
 * Cart page — like WooCommerce's cart.php + cart-totals.php.
 * The data is personal (via a cookie with a token), so no cache, and it lives inside <Suspense>.
 */
export async function CartView() {
  let cart: Cart;
  try {
    cart = await getCart();
  } catch (err) {
    // Служебные «ошибки» Next (cookies() при пререндере помечает блок динамическим) — не наши,
    // их надо пробросить дальше, иначе ломается механизм динамических «дыр».
    // Next's internal "errors" (cookies() during prerender marks the block as dynamic) aren't ours,
    // they must be rethrown, otherwise the dynamic "holes" mechanism breaks.
    unstable_rethrow(err);
    console.warn("[cart] failed to load:", (err as Error).message);
    return (
      <p className="rounded-xl border p-6 text-destructive">
        Could not load the cart
        {err instanceof WpRequestError ? `: ${err.message}` : ""}. Please
        refresh the page.
      </p>
    );
  }

  if (cart.items.length === 0) {
    // cart-empty.php
    return (
      <div className="grid justify-items-center gap-4 rounded-xl border border-dashed px-6 py-16 text-center">
        <ShoppingBagIcon
          className="size-12 text-muted-foreground"
          aria-hidden
        />
        <p className="text-lg font-medium">Your cart is currently empty.</p>
        <Button
          variant="cta"
          nativeButton={false}
          render={<Link href="/shop" />}
        >
          Return to shop
        </Button>
      </div>
    );
  }

  const money = (minor: number) => formatMoney(minor, cart.currency);
  // Названия стран/регионов для «Shipping to California, United States» — из настроек чекаута.
  // Country/state names for "Shipping to California, United States" — from the checkout settings.
  const { data: places } = await getCheckoutSettings();
  const placeName = (d: Cart["shippingPackages"][number]["destination"]) =>
    [d.city, places.states[d.country]?.[d.state] ?? d.state, places.countries[d.country] ?? d.country]
      .filter(Boolean)
      .join(", ");

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <section
        aria-label="Cart items"
        className="grid content-start gap-4"
      >
        {cart.errors.length > 0 && (
          <ul
            role="alert"
            className="grid gap-1 rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive"
          >
            {cart.errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        )}
        <ul className="divide-y rounded-xl border">
          {cart.items.map((item) => (
            <li
              key={item.key}
              className="grid grid-cols-[5rem_minmax(0,1fr)] gap-4 p-4 sm:grid-cols-[6rem_minmax(0,1fr)_auto]"
            >
              <Link
                href={item.href}
                className="relative aspect-square overflow-hidden rounded-lg bg-muted"
              >
                {item.image && (
                  <Image
                    src={item.image.url}
                    alt=""
                    fill
                    sizes="96px"
                    className="object-cover"
                  />
                )}
              </Link>
              <div className="grid content-start gap-1.5">
                <Link
                  href={item.href}
                  className="font-semibold hover:underline"
                >
                  {item.name}
                </Link>
                {item.variation.length > 0 && (
                  // Выбранная вариация: «Color: Blue · Logo: Yes».
                  // The selected variation: "Color: Blue · Logo: Yes".
                  <p className="text-sm text-muted-foreground">
                    {item.variation
                      .map((v) => `${v.attribute}: ${v.value}`)
                      .join(" · ")}
                  </p>
                )}
                <p className="text-sm tabular-nums">
                  {item.regularPrice > item.price && (
                    <del className="mr-1.5 text-muted-foreground">
                      {money(item.regularPrice)}
                    </del>
                  )}
                  <span
                    className={cn(
                      item.regularPrice > item.price && "text-destructive",
                    )}
                  >
                    {money(item.price)}
                  </span>
                </p>
                <CartItemControls item={item} />
              </div>
              <p className="col-start-2 font-semibold tabular-nums sm:col-start-3 sm:text-right">
                {money(item.lineTotal)}
              </p>
            </li>
          ))}
        </ul>
        <Link
          href="/shop"
          className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          ← Continue shopping
        </Link>
      </section>

      {/* «Итого в корзине» — cart-totals.php */}
      {/* "Cart totals" — cart-totals.php */}
      <aside
        aria-label="Cart totals"
        className="grid content-start gap-5 rounded-xl border p-5 lg:sticky lg:top-20 lg:self-start"
      >
        <h2 className="text-lg font-semibold">Cart totals</h2>
        <CouponForm
          applied={cart.coupons.map((c) => ({
            code: c.code,
            label: `${c.code} −${money(c.discount)}`,
          }))}
        />
        <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 border-t pt-4 text-sm tabular-nums">
          <dt className="text-muted-foreground">Subtotal ({cart.itemsCount})</dt>
          <dd>{money(cart.totals.items)}</dd>
          {cart.totals.discount > 0 && (
            <>
              <dt className="text-muted-foreground">Discount</dt>
              <dd className="text-destructive">
                −{money(cart.totals.discount)}
              </dd>
            </>
          )}
          {cart.needsShipping && (
            // Как cart-shipping.php: тарифы с выбором и куда считается доставка.
            // Like cart-shipping.php: selectable rates and where shipping is calculated to.
            <div className="col-span-2 grid gap-2 border-t pt-3">
              {cart.shippingPackages.some((p) => p.rates.length > 0) ? (
                <ShippingRates
                  packages={cart.shippingPackages.map((p) => ({
                    id: p.id,
                    name: cart.shippingPackages.length > 1 ? p.name : "Shipping",
                    rates: p.rates.map((r) => ({
                      id: r.id,
                      selected: r.selected,
                      label: r.price > 0 ? `${r.name}: ${money(r.price)}` : r.name,
                    })),
                  }))}
                />
              ) : (
                <p className="text-muted-foreground">Shipping options will be updated during checkout.</p>
              )}
              {cart.shippingPackages[0]?.destination.country && (
                <p className="text-xs text-muted-foreground">
                  Shipping to {placeName(cart.shippingPackages[0].destination)}.
                </p>
              )}
            </div>
          )}
          {cart.totals.tax > 0 && (
            <>
              <dt className="text-muted-foreground">Tax</dt>
              <dd>{money(cart.totals.tax)}</dd>
            </>
          )}
          <dt className="border-t pt-3 text-base font-semibold">Total</dt>
          <dd className="border-t pt-3 text-base font-semibold">
            {money(cart.totals.total)}
          </dd>
        </dl>
        <Button
          size="lg"
          variant="cta"
          className="w-full"
          nativeButton={false}
          render={<Link href="/checkout" />}
        >
          Proceed to checkout
        </Button>
      </aside>
    </div>
  );
}
