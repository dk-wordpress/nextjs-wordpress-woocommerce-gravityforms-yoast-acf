import type { Metadata } from "next";
import { Suspense } from "react";

import { CheckoutView } from "@/components/checkout/checkout-view";
import { PageFallback } from "@/components/site/loading-fallback";

/**
 * /checkout — оформление заказа (страница с [woocommerce_checkout] в WP).
 *
 * /checkout — checkout (the page with [woocommerce_checkout] in WP).
 */
export const metadata: Metadata = {
  title: "Checkout",
  robots: { index: false, follow: false },
};

export default function CheckoutPage() {
  return (
    <div className="container mx-auto grid gap-8 px-4 py-8">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Checkout</h1>
      {/* Корзина по cookie — данные запроса, поэтому внутри Suspense. */}
      {/* The cart comes from a cookie — request-time data, hence inside Suspense. */}
      <Suspense fallback={<PageFallback className="px-0" variant="plain" />}>
        <CheckoutView />
      </Suspense>
    </div>
  );
}
