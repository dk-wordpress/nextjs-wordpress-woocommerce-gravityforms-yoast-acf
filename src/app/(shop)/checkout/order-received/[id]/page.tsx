import { CircleCheckIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import { PageFallback } from "@/components/site/loading-fallback";
import { Button } from "@/components/ui/button";
import { customerToken, getOrder as getAccountOrder } from "@/lib/woo/account";
import { getLastOrder } from "@/lib/woo/checkout";
import { formatMoney } from "@/lib/woo/format";

/**
 * /checkout/order-received/123 — «Заказ принят» (thankyou.php).
 * Заказ показываем, только если его данные есть в httpOnly-cookie этого браузера:
 * подставив чужой номер в URL, чужой заказ не увидеть.
 *
 * /checkout/order-received/123 — "Order received" (thankyou.php).
 * The order is shown only if its data is in this browser's httpOnly cookie:
 * putting someone else's number into the URL won't reveal their order.
 */
export const metadata: Metadata = {
  title: "Order received",
  robots: { index: false, follow: false },
};

// С Cache Components нужен хотя бы один вариант; реальные заказы — динамические (cookie).
// With Cache Components at least one variant is required; real orders are dynamic (cookie).
export function generateStaticParams() {
  return [{ id: "0" }];
}

const STATUS: Record<string, string> = {
  pending: "Pending payment",
  processing: "Processing",
  "on-hold": "On hold (awaiting payment confirmation)",
  completed: "Completed",
};

export default function OrderReceivedPage(
  props: PageProps<"/checkout/order-received/[id]">,
) {
  return (
    <div className="container mx-auto grid gap-8 px-4 py-8">
      <Suspense fallback={<PageFallback className="px-0" variant="plain" />}>
        <OrderReceived params={props.params} />
      </Suspense>
    </div>
  );
}

async function OrderReceived({
  params,
}: Pick<PageProps<"/checkout/order-received/[id]">, "params">) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const order = await getLastOrder(id);

  // Заказ вошедшего покупателя (привязан к аккаунту) Store API по ключу уже не отдаёт —
  // показываем его в «Моём аккаунте» с баннером «Спасибо» (как WooCommerce для зарегистрированных).
  // A logged-in customer's order (tied to the account) is no longer returned by the Store API by key —
  // show it in "My account" with a "Thank you" banner (like WooCommerce does for registered users).
  // redirect() тоже бросает исключение, поэтому код ниже не выполнится.
  // redirect() also throws, so the code below won't run.
  if (!order && (await customerToken()) && (await getAccountOrder(id))) {
    redirect(`/my-account/view-order/${id}?received=1`);
  }

  if (!order) {
    return (
      <div className="grid justify-items-start gap-3">
        <h1 className="text-3xl font-bold tracking-tight">Order #{id}</h1>
        <p className="text-muted-foreground">
          Order details are only available in the browser where the order was
          placed. An email with the details has been sent to you.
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

  const money = (minor: number) => formatMoney(minor, order.currency);
  const b = order.billing;

  return (
    <div className="grid max-w-3xl gap-8">
      <header className="grid gap-2">
        <CircleCheckIcon
          className="size-10 text-emerald-600 dark:text-emerald-400"
          aria-hidden
        />
        <h1 className="text-3xl font-bold tracking-tight">
          Thank you. Your order has been received.
        </h1>
        <p className="text-muted-foreground">
          A confirmation has been sent to {b.email}.
        </p>
      </header>

      {/* woocommerce_thankyou_order_received_text + order overview */}
      <dl className="grid gap-4 rounded-xl border p-4 text-sm sm:grid-cols-4">
        <div>
          <dt className="text-muted-foreground">Order number</dt>
          <dd className="font-semibold">#{order.number}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Status</dt>
          <dd className="font-semibold">
            {STATUS[order.status] ?? order.status}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Total</dt>
          <dd className="font-semibold tabular-nums">
            {money(order.totals.total)}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Payment method</dt>
          <dd className="font-semibold">{order.paymentMethodTitle || "—"}</dd>
        </div>
      </dl>

      <section aria-labelledby="order-items" className="grid gap-3">
        <h2 id="order-items" className="text-xl font-semibold">
          Order details
        </h2>
        <table className="w-full text-sm">
          <tbody>
            {order.items.map((i) => (
              <tr key={i.key} className="border-b">
                <td className="py-2.5">
                  {i.name}{" "}
                  <span className="text-muted-foreground">× {i.quantity}</span>
                  {i.variation && (
                    <div className="text-xs text-muted-foreground">
                      {i.variation}
                    </div>
                  )}
                </td>
                <td className="py-2.5 text-right tabular-nums">
                  {money(i.total)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot className="tabular-nums">
            {/* Как get_order_item_totals(): Subtotal → Discount → Shipping → Total. */}
            {/* Like get_order_item_totals(): Subtotal → Discount → Shipping → Total. */}
            <tr>
              <th scope="row" className="pt-2 text-left font-normal text-muted-foreground">
                Subtotal
              </th>
              <td className="pt-2 text-right">{money(order.totals.items)}</td>
            </tr>
            {order.totals.discount > 0 && (
              <tr>
                <th
                  scope="row"
                  className="pt-2 text-left font-normal text-muted-foreground"
                >
                  Discount
                </th>
                <td className="pt-2 text-right">
                  −{money(order.totals.discount)}
                </td>
              </tr>
            )}
            {order.totals.shipping > 0 && (
              <tr>
                <th
                  scope="row"
                  className="pt-2 text-left font-normal text-muted-foreground"
                >
                  Shipping
                </th>
                <td className="pt-2 text-right">
                  {money(order.totals.shipping)}
                </td>
              </tr>
            )}
            <tr>
              <th scope="row" className="pt-3 text-left text-base">
                Total
              </th>
              <td className="pt-3 text-right text-base font-semibold">
                {money(order.totals.total)}
              </td>
            </tr>
          </tfoot>
        </table>
        {order.note && (
          <p className="text-sm text-muted-foreground">
            Note: {order.note}
          </p>
        )}
      </section>

      {/* Адреса как в order-details-customer.php: две колонки — оплата и доставка. */}
      {/* Addresses like order-details-customer.php: two columns — billing and shipping. */}
      <div className="grid gap-6 sm:grid-cols-2">
        <section aria-labelledby="billing" className="grid content-start gap-2 text-sm">
          <h2 id="billing" className="text-xl font-semibold">
            Billing address
          </h2>
          <address className="whitespace-pre-line not-italic leading-relaxed">
            {[...order.billingLines, b.phone, b.email].filter(Boolean).join("\n")}
          </address>
        </section>
        {order.shippingLines && (
          <section aria-labelledby="shipping" className="grid content-start gap-2 text-sm">
            <h2 id="shipping" className="text-xl font-semibold">
              Shipping address
            </h2>
            <address className="whitespace-pre-line not-italic leading-relaxed">{order.shippingLines.join("\n")}</address>
          </section>
        )}
      </div>

      <Button
        variant="cta"
        className="justify-self-start"
        nativeButton={false}
        render={<Link href="/shop" />}
      >
        Continue shopping
      </Button>
    </div>
  );
}
