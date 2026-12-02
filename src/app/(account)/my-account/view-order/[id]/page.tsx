import Link from "next/link";
import { notFound } from "next/navigation";

import { AccountLayout, AuthScreen } from "@/components/account/account-layout";
import {
  AccountPage,
  accountMetadata,
} from "@/components/account/account-page";
import { WpContent } from "@/components/wp/wp-content";
import { customerToken, getOrder } from "@/lib/woo/account";
import { getDateFormatter } from "@/lib/wp";

/**
 * /my-account/view-order/123 — заказ покупателя (view-order.php). Чужой заказ — 404 (проверяет WP).
 *
 * /my-account/view-order/123 — the customer's order (view-order.php). Someone else's order is a 404 (WP checks).
 */
export const metadata = accountMetadata("Order");

export function generateStaticParams() {
  return [{ id: "0" }];
}

export default function ViewOrderPage(
  props: PageProps<"/my-account/view-order/[id]">,
) {
  return (
    <AccountPage>
      <Content params={props.params} searchParams={props.searchParams} />
    </AccountPage>
  );
}

async function Content({
  params,
  searchParams,
}: Pick<PageProps<"/my-account/view-order/[id]">, "params" | "searchParams">) {
  // Формат даты/времени, часовой пояс и язык — из «Настройки → Общие» WP. / From WP Settings → General.
  const dates = await getDateFormatter();
  const id = Number((await params).id);
  // ?received=1 — сюда пришли сразу после оформления (thankyou.php для вошедшего покупателя).
  // ?received=1 — we arrived right after checkout (thankyou.php for a logged-in customer).
  const justPlaced = (await searchParams).received === "1";
  if (!Number.isInteger(id) || id <= 0) notFound();
  if (!(await customerToken()))
    return <AuthScreen next={`/my-account/view-order/${id}`} />;
  const order = await getOrder(id);
  if (!order) notFound();

  return (
    <AccountLayout active="orders" title={`Order #${order.number}`}>
      {justPlaced && (
        <p
          role="status"
          className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300"
        >
          Thank you. Your order has been received. A confirmation has been sent to {order.email}.
        </p>
      )}
      <p className="text-sm">
        Order <strong>#{order.number}</strong> was placed on{" "}
        <strong>{dates.date(order.date)}</strong> and is currently{" "}
        <strong>{order.statusLabel}</strong>.
      </p>

      {order.notes.length > 0 && (
        <section className="grid gap-2">
          <h3 className="font-semibold">Order updates</h3>
          <ol className="grid gap-2">
            {order.notes.map((n) => (
              <li key={n.date} className="rounded-lg border p-3 text-sm">
                <time className="text-xs text-muted-foreground">
                  {dates.date(n.date)}
                </time>
                <WpContent html={n.html} />
              </li>
            ))}
          </ol>
        </section>
      )}

      <section className="grid gap-2">
        <h3 className="font-semibold">Order details</h3>
        <table className="w-full text-sm">
          <tbody className="divide-y">
            {order.items.map((i, index) => (
              <tr key={index}>
                <td className="py-2.5">
                  {i.href ? (
                    <Link href={i.href} className="hover:underline">
                      {i.name}
                    </Link>
                  ) : (
                    i.name
                  )}{" "}
                  <span className="text-muted-foreground">× {i.quantity}</span>
                  {i.meta && (
                    <div className="text-xs text-muted-foreground">
                      {i.meta}
                    </div>
                  )}
                </td>
                <td className="py-2.5 text-right tabular-nums">{i.total}</td>
              </tr>
            ))}
          </tbody>
          {/* Строки итогов WooCommerce (get_order_item_totals): подытог, доставка, оплата, итого. */}
          {/* WooCommerce total rows (get_order_item_totals): subtotal, shipping, payment, total. */}
          <tfoot className="border-t">
            {order.totals.map((t) => (
              <tr key={t.label}>
                <th
                  scope="row"
                  className="py-1.5 text-left font-normal text-muted-foreground"
                >
                  {t.label}
                </th>
                <td className="py-1.5 text-right tabular-nums">{t.value}</td>
              </tr>
            ))}
          </tfoot>
        </table>
        {order.note && (
          <p className="text-sm text-muted-foreground">
            Note: {order.note}
          </p>
        )}
      </section>

      <div className="grid gap-6 sm:grid-cols-2">
        <section className="grid gap-2 text-sm">
          <h3 className="font-semibold">Billing address</h3>
          <address className="whitespace-pre-line not-italic leading-relaxed">
            {order.billing}
            {order.phone && `\n${order.phone}`}
            {order.email && `\n${order.email}`}
          </address>
        </section>
        {order.shipping && (
          <section className="grid gap-2 text-sm">
            <h3 className="font-semibold">Shipping address</h3>
            <address className="whitespace-pre-line not-italic leading-relaxed">
              {order.shipping}
            </address>
          </section>
        )}
      </div>
    </AccountLayout>
  );
}
