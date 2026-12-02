import Link from "next/link";

import { AccountLayout, AuthScreen } from "@/components/account/account-layout";
import {
  AccountPage,
  accountMetadata,
} from "@/components/account/account-page";
import { Button } from "@/components/ui/button";
import { getDownloads } from "@/lib/woo/account";
import { getDateFormatter } from "@/lib/wp";

/**
 * /my-account/downloads — скачиваемые товары (downloads.php). Ссылки подписывает WooCommerce.
 *
 * /my-account/downloads — downloadable products (downloads.php). WooCommerce signs the links.
 */
export const metadata = accountMetadata("Downloads");

export default function DownloadsPage() {
  return (
    <AccountPage>
      <Content />
    </AccountPage>
  );
}

async function Content() {
  // Формат даты/времени, часовой пояс и язык — из «Настройки → Общие» WP. / From WP Settings → General.
  const dates = await getDateFormatter();
  const downloads = await getDownloads();
  if (!downloads) return <AuthScreen next="/my-account/downloads" />;
  return (
    <AccountLayout active="downloads" title="Downloads">
      {downloads.length === 0 ? (
        <div className="grid justify-items-start gap-3 rounded-xl border border-dashed p-6">
          <p>No downloads available yet.</p>
          <Button
            variant="cta"
            nativeButton={false}
            render={<Link href="/shop" />}
          >
            Browse products
          </Button>
        </div>
      ) : (
        <ul className="divide-y rounded-xl border">
          {downloads.map((d) => (
            <li
              key={d.id + d.url}
              className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm"
            >
              <div>
                <p className="font-medium">{d.product}</p>
                <p className="text-xs text-muted-foreground">
                  {d.name} · downloads remaining:{" "}
                  {d.remaining === "" ? "∞" : d.remaining}
                  {d.expires && ` · expires ${dates.date(d.expires)}`}
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                nativeButton={false}
                render={<a href={d.url} />}
              >
                Download
              </Button>
            </li>
          ))}
        </ul>
      )}
    </AccountLayout>
  );
}
