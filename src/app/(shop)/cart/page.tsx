import type { Metadata } from "next";
import { Suspense } from "react";

import { CartView } from "@/components/cart/cart-view";
import { LoadingHold } from "@/components/site/loading-fallback";

/**
 * /cart — корзина (аналог страницы «Корзина» WooCommerce с шорткодом [woocommerce_cart]).
 * Явный маршрут важнее catch-all, WP-страница «Cart» сюда не попадает.
 *
 * /cart — the cart (like WooCommerce's "Cart" page with the [woocommerce_cart] shortcode).
 * The explicit route wins over the catch-all, so the WP "Cart" page doesn't land here.
 */
export const metadata: Metadata = {
  title: "Cart",
  // Персональная страница — поисковикам нечего индексировать (WooCommerce делает так же).
  // A personal page — nothing for search engines to index (WooCommerce does the same).
  robots: { index: false, follow: false },
};

export default function CartPage() {
  return (
    <div className="container mx-auto grid gap-8 px-4 py-8">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Cart</h1>
      {/* Корзина читает cookie (данные запроса) → динамическая часть внутри Suspense,
          заголовок и шапка отдаются сразу из статического каркаса. */}
      {/* The cart reads a cookie (request data) → the dynamic part goes inside Suspense,
          while the title and header are served immediately from the static shell. */}
      <Suspense
        fallback={
          <div className="h-64 animate-pulse rounded-xl bg-muted">
            <LoadingHold />
          </div>
        }
      >
        <CartView />
      </Suspense>
    </div>
  );
}
