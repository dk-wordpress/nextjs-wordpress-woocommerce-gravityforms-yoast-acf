"use client";

import { LoaderCircleIcon, MinusIcon, PlusIcon, ShoppingCartIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { addGroupedToCart, type GroupedAddResult } from "@/lib/actions/cart";
import type { ProductSummary } from "@/lib/woo/types";

/**
 * Сгруппированный товар — как шаблон single-product/add-to-cart/grouped.php:
 * таблица дочерних товаров, у каждого «покупаемого» — своё количество (по умолчанию 0),
 * одна кнопка «Add to cart» на всю группу. Вариативные/внешние дочерние товары в корзину
 * отсюда не кладутся — у них своя кнопка (как в WooCommerce).
 *
 * A grouped product — like the single-product/add-to-cart/grouped.php template:
 * a table of child products, each purchasable one has its own quantity (0 by default),
 * one "Add to cart" button for the whole group. Variable/external children aren't added
 * from here — they get their own button (like in WooCommerce).
 */
export function GroupedAddToCart({ products }: { products: ProductSummary[] }) {
  // Количества по id товара — объект в state, обновляем иммутабельно (новый объект → React перерисует).
  // Quantities by product id — an object in state, updated immutably (a new object → React re-renders).
  const [qty, setQty] = useState<Record<number, number>>({});
  const [result, setResult] = useState<GroupedAddResult | null>(null);
  const [pending, startTransition] = useTransition();

  const buyable = (p: ProductSummary) => p.type === "simple" && p.inStock;
  const change = (id: number, delta: number) =>
    setQty((q) => ({ ...q, [id]: Math.min(99, Math.max(0, (q[id] ?? 0) + delta)) }));

  const submit = () =>
    startTransition(async () => {
      const items = products.filter(buyable).map((p) => ({ id: p.id, name: p.name, quantity: qty[p.id] ?? 0 }));
      const res = await addGroupedToCart(items);
      setResult(res);
      // Как WooCommerce после успешного добавления: поля сбрасываются в 0.
      // Like WooCommerce after a successful add: the fields reset to 0.
      if (res.ok && res.added.length) setQty({});
    });

  return (
    <div className="grid gap-4">
      <ul className="divide-y rounded-xl border">
        {products.map((g) => (
          <li key={g.id} className="flex items-center gap-3 p-3">
            <span className="relative size-14 shrink-0 overflow-hidden rounded-md bg-muted">
              {g.image && <Image src={g.image.url} alt="" fill sizes="56px" className="object-cover" />}
            </span>
            <div className="grid min-w-0 flex-1 gap-0.5">
              <Link href={g.href} className="truncate font-medium hover:underline">
                {g.name}
              </Link>
              <span className="woo-price text-sm" dangerouslySetInnerHTML={{ __html: g.priceHtml }} />
              {!g.inStock && <span className="text-xs text-destructive">Out of stock</span>}
            </div>

            {buyable(g) ? (
              // Счётчик количества: «−» не опускается ниже 0 — 0 значит «не добавлять».
              // The quantity stepper: "−" doesn't go below 0 — 0 means "don't add".
              <div className="flex h-10 shrink-0 items-center rounded-full border">
                <button
                  type="button"
                  aria-label={`Decrease quantity of ${g.name}`}
                  onClick={() => change(g.id, -1)}
                  className="grid size-10 place-items-center rounded-full hover:bg-muted"
                >
                  <MinusIcon className="size-4" />
                </button>
                <span className="w-7 text-center tabular-nums" aria-live="polite" aria-label={`${g.name} quantity`}>
                  {qty[g.id] ?? 0}
                </span>
                <button
                  type="button"
                  aria-label={`Increase quantity of ${g.name}`}
                  onClick={() => change(g.id, 1)}
                  className="grid size-10 place-items-center rounded-full hover:bg-muted"
                >
                  <PlusIcon className="size-4" />
                </button>
              </div>
            ) : (
              g.inStock && (
                // Вариативный → «Select options» на страницу товара; внешний → ссылка партнёра.
                // Variable → "Select options" to the product page; external → the affiliate link.
                <Button
                  variant="outline"
                  size="sm"
                  className="h-auto min-h-7 max-w-[55%] shrink-0 whitespace-normal rounded-full py-1 text-center leading-snug"
                  nativeButton={false}
                  render={
                    g.button.external ? (
                      <a href={g.button.href} target="_blank" rel="noopener noreferrer" />
                    ) : (
                      <Link href={g.button.href} />
                    )
                  }
                >
                  {g.button.text}
                </Button>
              )
            )}
          </li>
        ))}
      </ul>

      {products.some(buyable) && (
        <div className="grid gap-2">
          <Button
            size="lg"
            variant="cta"
            className="h-11 w-fit rounded-full px-6"
            disabled={pending}
            onClick={submit}
          >
            {pending ? <LoaderCircleIcon className="animate-spin" /> : <ShoppingCartIcon />}
            Add to cart
          </Button>
          <div aria-live="polite" className="grid gap-1 text-sm">
            {result && !result.ok && <p className="text-destructive">{result.message}</p>}
            {result?.ok && result.added.length > 0 && (
              <p className="text-emerald-600 dark:text-emerald-400">
                {addedMessage(result.added)}{" "}
                <Link href="/cart" className="font-medium underline underline-offset-4">
                  View cart →
                </Link>
              </p>
            )}
            {result?.ok && result.errors.map((e) => <p key={e} className="text-destructive">{e}</p>)}
          </div>
        </div>
      )}
    </div>
  );
}

/** Текст как у wc_add_to_cart_message(): «“A” and “B” have been added to your cart.» / Text like wc_add_to_cart_message(). */
function addedMessage(names: string[]): string {
  const quoted = names.map((n) => `“${n}”`);
  const list = quoted.length > 1 ? `${quoted.slice(0, -1).join(", ")} and ${quoted.at(-1)}` : quoted[0];
  return `${list} ${quoted.length > 1 ? "have" : "has"} been added to your cart.`;
}
