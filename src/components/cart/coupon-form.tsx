"use client";

import { XIcon } from "lucide-react";
import { useActionState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  applyCouponAction,
  removeCoupon,
  type CartActionResult,
} from "@/lib/actions/cart";

/**
 * Купоны — форма «Применить купон» и снятие уже применённых (как в cart.php).
 *
 * Coupons — the "Apply coupon" form and removal of already applied ones (as in cart.php).
 */
export function CouponForm({
  applied,
}: {
  applied: { code: string; label: string }[];
}) {
  const [state, action, pending] = useActionState<
    CartActionResult | null,
    FormData
  >(applyCouponAction, null);
  const [removing, startRemoving] = useTransition();

  return (
    <div className="grid gap-3">
      {applied.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {applied.map((c) => (
            <li key={c.code}>
              <button
                type="button"
                disabled={removing}
                onClick={() =>
                  startRemoving(async () => void (await removeCoupon(c.code)))
                }
                className="inline-flex items-center gap-1 rounded-full bg-primary/10 py-0.5 pr-1.5 pl-2.5 text-xs font-medium text-primary hover:bg-destructive/10 hover:text-destructive"
                aria-label={`Remove coupon ${c.code}`}
              >
                {c.label}
                <XIcon className="size-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form action={action} className="flex gap-2">
        <label className="flex-1">
          <span className="sr-only">Coupon code</span>
          <Input name="coupon" placeholder="Coupon code" autoComplete="off" />
        </label>
        <Button type="submit" variant="outline" disabled={pending}>
          {pending ? "…" : "Apply coupon"}
        </Button>
      </form>
      <p aria-live="polite" className="text-sm">
        {state && !state.ok && (
          <span className="text-destructive">{state.message}</span>
        )}
        {state?.ok && (
          <span className="text-emerald-600 dark:text-emerald-400">
            Coupon code applied successfully.
          </span>
        )}
      </p>
    </div>
  );
}
