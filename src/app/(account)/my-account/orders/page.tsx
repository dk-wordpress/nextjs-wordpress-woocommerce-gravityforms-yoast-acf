import Link from "next/link";

import { AccountLayout, AuthScreen } from "@/components/account/account-layout";
import {
  AccountPage,
  accountMetadata,
} from "@/components/account/account-page";
import { Button } from "@/components/ui/button";
import { getOrders } from "@/lib/woo/account";
import { getDateFormatter } from "@/lib/wp";

/**
 * /my-account/orders?page=2 — список заказов (orders.php).
 *
 * /my-account/orders?page=2 — order list (orders.php).
 */
export const metadata = accountMetadata("Orders");

// PageProps<"/маршрут"> — глобальный тип, который Next генерирует из структуры папок:
// params и searchParams в нём — Promise (Next 15+), их нужно await.
// PageProps<"/route"> is a global type Next generates from the folder structure:
// params and searchParams are Promises (Next 15+) and must be awaited.
export default function OrdersPage(props: PageProps<"/my-account/orders">) {
  return (
    <AccountPage>
      <Content searchParams={props.searchParams} />
    </AccountPage>
  );
}

async function Content({
  searchParams,
}: {
  searchParams: PageProps<"/my-account/orders">["searchParams"];
}) {
  // Формат даты/времени, часовой пояс и язык — из «Настройки → Общие» WP. / From WP Settings → General.
  const dates = await getDateFormatter();
  const raw = Number((await searchParams).page);
  const page = Number.isInteger(raw) && raw > 1 ? raw : 1;
  const data = await getOrders(page);
  if (!data) return <AuthScreen next="/my-account/orders" />;

  return (
    <AccountLayout active="orders" title="Orders">
      {data.orders.length === 0 ? (
        <div className="grid justify-items-start gap-3 rounded-xl border border-dashed p-6">
          <p>No order has been made yet.</p>
          <Button
            variant="cta"
            nativeButton={false}
            render={<Link href="/shop" />}
          >
            Browse products
          </Button>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Order</th>
                  <th className="px-4 py-2.5 font-medium">Date</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium">Total</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y">
                {data.orders.map((o) => (
                  <tr key={o.id}>
                    <td className="px-4 py-3 font-medium">
                      <Link
                        href={`/my-account/view-order/${o.id}`}
                        className="hover:underline"
                      >
                        #{o.number}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {dates.date(o.date)}
                    </td>
                    <td className="px-4 py-3">{o.statusLabel}</td>
                    <td className="px-4 py-3 tabular-nums">
                      {o.total}{" "}
                      <span className="text-muted-foreground">
                        for {o.itemCount} {o.itemCount === 1 ? "item" : "items"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        variant="outline"
                        size="sm"
                        nativeButton={false}
                        render={
                          <Link href={`/my-account/view-order/${o.id}`} />
                        }
                      >
                        View
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data.pages > 1 && (
            <nav aria-label="Orders pagination" className="flex justify-between">
              {page > 1 ? (
                <Button
                  variant="outline"
                  nativeButton={false}
                  render={<Link href={`/my-account/orders?page=${page - 1}`} />}
                >
                  ← Previous
                </Button>
              ) : (
                <span />
              )}
              {page < data.pages && (
                <Button
                  variant="outline"
                  nativeButton={false}
                  render={<Link href={`/my-account/orders?page=${page + 1}`} />}
                >
                  Next →
                </Button>
              )}
            </nav>
          )}
        </>
      )}
    </AccountLayout>
  );
}
