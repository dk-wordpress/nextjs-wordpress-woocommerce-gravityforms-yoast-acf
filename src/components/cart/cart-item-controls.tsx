"use client";

import {
  MinusIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react";
import { useOptimistic, useTransition } from "react";
import { toast } from "sonner";

import { removeCartItem, updateCartItem } from "@/lib/actions/cart";
import { cn } from "@/lib/utils";
import type { CartItem } from "@/lib/woo/cart";

/**
 * Количество и удаление строки корзины. Каждое нажатие — Server Action к Store API,
 * затем refresh() перерисует страницу с новыми суммами (как «Обновить корзину» в WooCommerce,
 * только без кнопки).
 *
 * Quantity and removal for a cart row. Each click is a Server Action to the Store API,
 * then refresh() re-renders the page with new totals (like WooCommerce's "Update cart",
 * just without the button).
 */
export function CartItemControls({ item }: { item: CartItem }) {
  const [isPending, startTransition] = useTransition();
  // useOptimistic: число меняется сразу по клику, пока сервер считает. Когда переход закончится,
  // React вернёт настоящее item.quantity (новое — или старое, если сервер отказал).
  // useOptimistic: the number changes instantly on click while the server works. When the transition
  // ends React falls back to the real item.quantity (the new one, or the old one if the server refused).
  const [quantity, setOptimisticQuantity] = useOptimistic(item.quantity);
  const { min, max, step, editable } = item.limits;

  const run = (action: () => ReturnType<typeof removeCartItem>, nextQuantity?: number) =>
    startTransition(async () => {
      if (nextQuantity !== undefined) setOptimisticQuantity(nextQuantity);
      const res = await action();
      if (!res.ok) toast.error(res.message);
    });

  return (
    <div className="grid justify-items-start gap-1">
      <div className={cn("flex items-center gap-2", isPending && "opacity-60")}>
        {editable ? (
          <div className="flex h-9 items-center rounded-full border">
            <button
              type="button"
              aria-label={`Reduce quantity of ${item.name}`}
              disabled={isPending || quantity - step < min}
              onClick={() =>
                run(() => updateCartItem(item.key, quantity - step), quantity - step)
              }
              className="grid size-9 place-items-center rounded-full hover:bg-muted disabled:opacity-40"
            >
              <MinusIcon className="size-3.5" />
            </button>
            <span
              className="w-7 text-center text-sm tabular-nums"
              aria-label="Quantity"
            >
              {quantity}
            </span>
            <button
              type="button"
              aria-label={`Increase quantity of ${item.name}`}
              disabled={isPending || quantity + step > max}
              onClick={() =>
                run(() => updateCartItem(item.key, quantity + step), quantity + step)
              }
              className="grid size-9 place-items-center rounded-full hover:bg-muted disabled:opacity-40"
            >
              <PlusIcon className="size-3.5" />
            </button>
          </div>
        ) : (
          <span className="text-sm">× {item.quantity}</span>
        )}
        <button
          type="button"
          aria-label={`Remove ${item.name} from cart`}
          disabled={isPending}
          onClick={() => run(() => removeCartItem(item.key))}
          className="grid size-9 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
        >
          <Trash2Icon className="size-4" />
        </button>
      </div>
    </div>
  );
}
