"use client";

import { CheckIcon, LoaderCircleIcon, ShoppingCartIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { addToCart } from "@/lib/actions/cart";
import { cn } from "@/lib/utils";

/**
 * «В корзину» прямо из карточки — аналог AJAX add to cart в WooCommerce (ajax_add_to_cart).
 * useTransition: пока Server Action выполняется — спиннер; потом «Добавлено» и тост с кнопкой «View cart».
 *
 * "Add to cart" right from the card — like WooCommerce's AJAX add to cart (ajax_add_to_cart).
 * useTransition: while the Server Action runs we show a spinner; then "Added" and a toast with a "View cart" button.
 */
export function AddToCartButton({
  productId,
  name,
  className,
}: {
  productId: number;
  /** Название — для текста уведомления. / Name — for the notification text. */
  name: string;
  className?: string;
}) {
  const router = useRouter();
  // isPending — true, пока идёт переход; startTransition оборачивает асинхронную работу.
  // isPending is true while the transition runs; startTransition wraps the async work.
  const [isPending, startTransition] = useTransition();
  // useState — локальное состояние компонента (в PHP аналога нет: каждый запрос с нуля).
  // useState is local component state (no PHP equivalent: every PHP request starts from scratch).
  const [result, setResult] = useState<"added" | string | null>(null);

  const add = () =>
    startTransition(async () => {
      const res = await addToCart(productId, 1);
      setResult(res.ok ? "added" : res.message);
      // Тот же текст, что у wc_add_to_cart_message(). / The same text as wc_add_to_cart_message().
      if (res.ok) {
        toast.success(`“${name}” has been added to your cart.`, {
          action: { label: "View cart", onClick: () => router.push("/cart") },
        });
      } else {
        toast.error(res.message);
      }
    });

  return (
    <div className={cn("relative z-10 grid gap-1.5", className)}>
      <Button
        variant="cta"
        className="w-full"
        disabled={isPending}
        onClick={add}
      >
        {isPending ? (
          <LoaderCircleIcon className="animate-spin" />
        ) : result === "added" ? (
          <CheckIcon />
        ) : (
          <ShoppingCartIcon />
        )}
        {result === "added" ? "Added" : "Add to cart"}
      </Button>
      {/* Результат сообщает тост (у sonner свой aria-live для скринридеров). */}
      {/* The toast reports the result (sonner has its own aria-live for screen readers). */}
    </div>
  );
}
