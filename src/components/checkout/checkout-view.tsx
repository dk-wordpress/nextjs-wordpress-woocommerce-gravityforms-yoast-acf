// Стили разметки WooCommerce — только на страницах магазина.
// WooCommerce markup styles — only on shop pages.
import "@/styles/woocommerce.css";

import Image from "next/image";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";

import { WpDataAlert } from "@/components/site/wp-data-alert";
import { Button } from "@/components/ui/button";
import { getCustomer } from "@/lib/woo/account";
import { getCart, type Cart } from "@/lib/woo/cart";
import { getCheckoutSettings } from "@/lib/woo/checkout";
import { formatMoney } from "@/lib/woo/format";

import { CheckoutForm } from "./checkout-form";
import { CouponForm } from "@/components/cart/coupon-form";

import { ShippingRates } from "./shipping-rates";

/**
 * Оформление заказа: данные корзины (персональные) + настройки формы (кэш).
 *
 * Checkout: cart data (personal) + form settings (cached).
 * Серверный компонент передаёт клиентской форме готовый JSX в проп summary — как слот.
 * The server component passes ready-made JSX to the client form via the summary prop — like a slot.
 */
export async function CheckoutView() {
  let cart: Cart;
  try {
    cart = await getCart();
  } catch (err) {
    unstable_rethrow(err);
    return (
      <p className="rounded-xl border p-6 text-destructive">
        Could not load the cart. Please refresh the page.
      </p>
    );
  }

  // Пустая корзина — оформлять нечего (WooCommerce в этом случае уводит в корзину).
  // Empty cart — nothing to check out (WooCommerce redirects to the cart in this case).
  if (cart.items.length === 0) {
    return (
      <div className="grid justify-items-center gap-4 rounded-xl border border-dashed px-6 py-16 text-center">
        <p className="text-lg font-medium">
          Your cart has no items to check out.
        </p>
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

  // Вошедший покупатель — адрес из аккаунта; гость — из сессии корзины Store API.
  // Logged-in customer — address from the account; guest — from the Store API cart session.
  const [settings, customer] = await Promise.all([getCheckoutSettings(), getCustomer().catch(() => null)]);
  const initial = customer?.billing.address_1
    ? { ...customer.billing, email: customer.billing.email || customer.email }
    : customer
      ? { ...cart.billingAddress, email: customer.email }
      : cart.billingAddress;
  const money = (minor: number) => formatMoney(minor, cart.currency);
  // Способы оплаты: включённые в WooCommerce И доступные для этой корзины (Store API).
  // Payment methods: enabled in WooCommerce AND available for this cart (Store API).
  const available = {
    ...settings.data,
    paymentMethods: settings.data.paymentMethods.filter((m) =>
      cart.paymentMethods.includes(m.id),
    ),
  };

  return (
    <div className="grid gap-6">
      <WpDataAlert
        results={[settings]}
        title="Checkout settings failed to load"
      />
      {/* Над формой, как в form-checkout.php: напоминание о входе и купон (свои формы — не внутри формы заказа). */}
      {/* Above the form, like form-checkout.php: the login reminder and the coupon (their own forms — not inside the order form). */}
      {!customer && settings.data.loginReminder && (
        <p className="rounded-lg border bg-muted/30 p-3 text-sm">
          Returning customer?{" "}
          <Link href="/my-account?redirect_to=/checkout" className="font-medium underline underline-offset-4">
            Click here to login
          </Link>
        </p>
      )}
      {settings.data.couponsEnabled && (
        <details className="group rounded-lg border bg-muted/30 p-3 text-sm" open={cart.coupons.length > 0}>
          <summary className="cursor-pointer">
            Have a coupon? <span className="font-medium underline underline-offset-4">Click here to enter your code</span>
          </summary>
          <div className="mt-3 max-w-md">
            <CouponForm
              applied={cart.coupons.map((c) => ({ code: c.code, label: `${c.code} −${money(c.discount)}` }))}
            />
          </div>
        </details>
      )}
      <CheckoutForm
        settings={available}
        initial={initial}
        needsShipping={cart.needsShipping}
        summary={
          <div className="grid gap-4 rounded-xl border p-4">
            <ul className="grid gap-3">
              {cart.items.map((item) => (
                <li key={item.key} className="flex items-center gap-3 text-sm">
                  <span className="relative size-12 shrink-0 overflow-hidden rounded-md bg-muted">
                    {item.image && (
                      <Image
                        src={item.image.url}
                        alt=""
                        fill
                        sizes="48px"
                        className="object-cover"
                      />
                    )}
                    <span className="absolute -top-1 -right-1 grid size-5 place-items-center rounded-full bg-foreground text-[10px] font-semibold text-background">
                      {item.quantity}
                    </span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">
                      {item.name}
                    </span>
                    {item.variation.length > 0 && (
                      <span className="block truncate text-xs text-muted-foreground">
                        {item.variation
                          .map((v) => `${v.attribute}: ${v.value}`)
                          .join(" · ")}
                      </span>
                    )}
                  </span>
                  {/* Как review-order.php: сумма строки до купонов — скидка отдельной строкой ниже. */}
                  {/* Like review-order.php: the line total before coupons — the discount is a separate row below. */}
                  <span className="tabular-nums">{money(item.lineSubtotal)}</span>
                </li>
              ))}
            </ul>

            {cart.needsShipping && cart.shippingPackages.length > 0 && (
              <ShippingRates
                packages={cart.shippingPackages.map((p) => ({
                  id: p.id,
                  // Одна посылка — просто «Shipping», как в WooCommerce. / One package — just "Shipping", like WooCommerce.
                  name: cart.shippingPackages.length > 1 ? p.name : "Shipping",
                  rates: p.rates.map((r) => ({
                    id: r.id,
                    selected: r.selected,
                    label: r.price > 0 ? `${r.name}: ${money(r.price)}` : r.name,
                  })),
                }))}
              />
            )}

            <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 border-t pt-3 text-sm tabular-nums">
              <dt className="text-muted-foreground">Subtotal</dt>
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
                <>
                  <dt className="text-muted-foreground">Shipping</dt>
                  <dd>
                    {cart.totals.shipping === null
                      ? "—"
                      : money(cart.totals.shipping)}
                  </dd>
                </>
              )}
              {cart.totals.tax > 0 && (
                <>
                  <dt className="text-muted-foreground">Tax</dt>
                  <dd>{money(cart.totals.tax)}</dd>
                </>
              )}
              <dt className="border-t pt-2 text-base font-semibold">Total</dt>
              <dd className="border-t pt-2 text-base font-semibold">
                {money(cart.totals.total)}
              </dd>
            </dl>
            <Link
              href="/cart"
              className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            >
              ← Edit cart
            </Link>
          </div>
        }
      />
    </div>
  );
}
