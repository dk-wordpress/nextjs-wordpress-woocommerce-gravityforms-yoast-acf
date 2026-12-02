"use client";

import { ShoppingBagIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import type { Cart } from "@/lib/woo/cart";
import { formatMoney } from "@/lib/woo/format";

import { CartItemControls } from "./cart-item-controls";

/**
 * Мини-корзина — шторка справа по клику на иконку в шапке (как виджет «Корзина» / Mini-Cart блок WooCommerce).
 * Данные корзины приходят пропом с сервера (CartLink). Кнопки ±/удалить — те же Server Actions,
 * что на странице корзины: после refresh() сервер перерисует шапку, и сюда придёт новый cart.
 *
 * Mini cart — a right-side drawer opened by the header icon (like WooCommerce's "Cart" widget / Mini-Cart block).
 * Cart data comes as a prop from the server (CartLink). The ± / remove buttons are the same Server Actions
 * as on the cart page: after refresh() the server re-renders the header and a new cart arrives here.
 */
/**
 * Только то, что нужно шторке. Корзина Store API хранит и адрес покупателя (billing_address) —
 * в клиентский компонент его не передаём: всё, что уходит в "use client", попадает в HTML страницы.
 *
 * Only what the drawer needs. The Store API cart also stores the customer address (billing_address) —
 * we don't pass it to the client component: everything sent into "use client" ends up in the page HTML.
 */
export type MiniCartData = Pick<Cart, "items" | "itemsCount" | "totals" | "currency">;

export function MiniCart({ cart }: { cart: MiniCartData }) {
  const [open, setOpen] = useState(false);
  const count = cart.itemsCount;
  const close = () => setOpen(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="relative"
            aria-label={count > 0 ? `Cart: ${count} ${count === 1 ? "item" : "items"}` : "Cart"}
          />
        }
      >
        <ShoppingBagIcon />
        {count > 0 && (
          <span className="absolute -top-0.5 -right-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] leading-none font-semibold text-primary-foreground tabular-nums">
            {count > 99 ? "99+" : count}
          </span>
        )}
      </SheetTrigger>

      <SheetContent side="right" className="w-full gap-0 sm:max-w-md">
        <SheetHeader className="border-b">
          <SheetTitle>Cart{count > 0 && ` (${count})`}</SheetTitle>
        </SheetHeader>

        {cart.items.length === 0 ? (
          <div className="grid flex-1 content-center justify-items-center gap-4 p-6 text-center">
            <ShoppingBagIcon className="size-10 text-muted-foreground" aria-hidden />
            <p className="font-medium">Your cart is currently empty.</p>
            <Button variant="cta" nativeButton={false} render={<Link href="/shop" onClick={close} />}>
              Return to shop
            </Button>
          </div>
        ) : (
          <>
            <ul className="flex-1 divide-y overflow-y-auto px-4">
              {cart.items.map((item) => (
                <li key={item.key} className="flex gap-3 py-4">
                  <Link
                    href={item.href}
                    onClick={close}
                    className="relative size-16 shrink-0 overflow-hidden rounded-md bg-muted"
                  >
                    {item.image && <Image src={item.image.url} alt="" fill sizes="64px" className="object-cover" />}
                  </Link>
                  <div className="grid min-w-0 flex-1 gap-1">
                    <div className="flex items-start justify-between gap-2">
                      <Link href={item.href} onClick={close} className="truncate font-medium hover:underline">
                        {item.name}
                      </Link>
                      <span className="shrink-0 text-sm font-semibold tabular-nums">
                        {formatMoney(item.lineTotal, cart.currency)}
                      </span>
                    </div>
                    {item.variation.length > 0 && (
                      <p className="truncate text-xs text-muted-foreground">
                        {item.variation.map((v) => `${v.attribute}: ${v.value}`).join(" · ")}
                      </p>
                    )}
                    <CartItemControls item={item} />
                  </div>
                </li>
              ))}
            </ul>

            <div className="grid gap-3 border-t p-4">
              <div className="flex justify-between text-base font-semibold tabular-nums">
                <span>Total</span>
                <span>{formatMoney(cart.totals.total, cart.currency)}</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" nativeButton={false} render={<Link href="/cart" onClick={close} />}>
                  View cart
                </Button>
                <Button variant="cta" nativeButton={false} render={<Link href="/checkout" onClick={close} />}>
                  Checkout
                </Button>
              </div>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
