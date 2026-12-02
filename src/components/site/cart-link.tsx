import { ShoppingBagIcon } from "lucide-react";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { navigation } from "next/cache";

import { Button } from "@/components/ui/button";
import { MiniCart } from "@/components/cart/mini-cart";
import { getCart, type Cart } from "@/lib/woo/cart";

/**
 * Иконка корзины в шапке со счётчиком и мини-корзиной — аналог cart fragments + Mini-Cart WooCommerce.
 * Серверный компонент: читает cookie с токеном и спрашивает Store API.
 * Это данные запроса, поэтому в шапке он обёрнут в <Suspense> — остальная шапка статическая.
 * После Server Action корзины refresh() перерисует его с новым числом.
 *
 * Cart icon in the header with a counter and mini-cart — the equivalent of WooCommerce cart fragments + Mini-Cart.
 * Server component: reads the token cookie and asks the Store API.
 * This is request data, so in the header it's wrapped in <Suspense> — the rest of the header is static.
 * After a cart Server Action, refresh() re-renders it with the new count.
 */
export async function CartLink() {
  // navigation(): этот блок зависит от посетителя (cookie / ?cpage) — откладываем его до перехода.
  // Тогда предзагрузка ссылки (prefetch) берётся из статического кэша CDN, а не считается на сервере.
  // navigation(): this block depends on the visitor (cookie / ?cpage) — defer it to the navigation,
  // so a link prefetch comes from the static CDN cache instead of a server render.
  await navigation();
  let cart: Cart;
  try {
    cart = await getCart();
  } catch (err) {
    unstable_rethrow(err); // служебные ошибки Next (динамический API при пререндере) — пробрасываем / internal Next errors (dynamic API during prerender) — rethrow them
    // Store API недоступен — просто иконка-ссылка: шапка не должна падать из-за корзины.
    // Store API unavailable — just an icon link: the header must not break because of the cart.
    return <CartIcon count={0} />;
  }
  // Клик по иконке открывает мини-корзину (шторку), а не уводит на /cart.
  // Пропы клиентского компонента сериализуются в HTML — передаём только нужное, без адреса покупателя.
  // Clicking the icon opens the mini-cart (a drawer) instead of going to /cart.
  // Client component props are serialized into the HTML — pass only what's needed, without the customer's address.
  const { items, itemsCount, totals, currency } = cart;
  return <MiniCart cart={{ items, itemsCount, totals, currency }} />;
}

/**
 * Сама иконка — и для готового счётчика, и для fallback пока он грузится.
 *
 * The icon itself — both for the loaded counter and for the fallback while it loads.
 */
export function CartIcon({ count }: { count: number }) {
  return (
    <Button
      variant="ghost"
      size="icon"
      className="relative"
      nativeButton={false}
      aria-label={count > 0 ? `Cart: ${count} ${count === 1 ? "item" : "items"}` : "Cart"}
      render={<Link href="/cart" />}
    >
      <ShoppingBagIcon />
      {count > 0 && (
        <span className="absolute -top-0.5 -right-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] leading-none font-semibold text-primary-foreground tabular-nums">
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Button>
  );
}
