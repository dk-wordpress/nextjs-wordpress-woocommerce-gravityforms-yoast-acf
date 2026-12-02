"use client";

import { LoaderCircleIcon, LockIcon } from "lucide-react";
import Link from "next/link";
import { useActionState, useRef, useState, useTransition, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  placeOrderAction,
  updateCheckoutDestination,
  type CheckoutFormState,
} from "@/lib/actions/checkout";
import { cn } from "@/lib/utils";
import type { CheckoutSettings } from "@/lib/woo/checkout";

import { AddressFields, type Destination } from "./address-fields";
import { TurnstileField } from "@/components/security/turnstile-field";

/**
 * Форма оформления заказа — аналог form-checkout.php:
 * «Платёжные данные» слева, «Ваш заказ» + оплата справа.
 * Клиентская: регионы зависят от выбранной страны, кнопка показывает отправку.
 * Отправка — Server Action placeOrderAction (Store API /checkout). Без JS — обычный POST формы.
 *
 * Checkout form — like form-checkout.php:
 * "Billing details" on the left, "Your order" + payment on the right.
 * Client component: states depend on the selected country, the button shows the submission.
 * Submission is the Server Action placeOrderAction (Store API /checkout). Without JS it's a plain form POST.
 */
export function CheckoutForm({
  settings,
  initial,
  summary,
  needsShipping,
}: {
  settings: CheckoutSettings;
  /** Товарам нужна доставка — показываем «Ship to a different address?». / Items need shipping — show "Ship to a different address?". */
  needsShipping: boolean;
  /**
   * Адрес из сессии WooCommerce — для предзаполнения.
   *
   * Address from the WooCommerce session — for prefilling.
   */
  initial: Record<string, string>;
  /**
   * Серверный блок «Ваш заказ» (товары и итоги).
   *
   * The server-rendered "Your order" block (items and totals).
   */
  summary: ReactNode;
}) {
  // useActionState: state — ответ Server Action, action — в <form action>, pending — идёт отправка.
  // useActionState: state is the Server Action's result, action goes into <form action>, pending — submitting.
  const [state, action, pending] = useActionState<CheckoutFormState, FormData>(
    placeOrderAction,
    {
      status: "idle",
    },
  );
  // После ошибки форма пересоздаётся (React 19 сбрасывает её после action) — берём введённое из state.
  // After an error the form is reset (React 19 resets it after an action) — take the entered values from state.
  const values = state.status === "error" ? state.values : {};
  const value = (name: string) =>
    values[`billing_${name}`] ?? initial[name] ?? "";

  // «Ship to a different address?» — по умолчанию из настроек WooCommerce (Shipping destination).
  // "Ship to a different address?" — defaults to the WooCommerce setting (Shipping destination).
  const [shipToDifferent, setShipToDifferent] = useState(
    values.ship_to_different_address ? values.ship_to_different_address === "on" : settings.shipToDifferent,
  );
  const shippingValue = (name: string) => values[`shipping_${name}`] ?? "";
  const [recalculating, startRecalc] = useTransition();
  // Последние известные «точки» адресов — чтобы при смене одного блока отправить и второй.
  // The last known address "destinations" — so changing one block also sends the other.
  const billingDest = useRef<Destination>({ country: value("country"), state: value("state"), postcode: value("postcode"), city: value("city") });
  const shippingDest = useRef<Destination | null>(null);
  const recalc = (ship: boolean) =>
    startRecalc(() =>
      updateCheckoutDestination(ship && shippingDest.current ? shippingDest.current : billingDest.current, ship, billingDest.current),
    );
  const [payment, setPayment] = useState(
    values.payment_method || settings.paymentMethods[0]?.id || "",
  );

  return (
    <form
      action={action}
      className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_24rem]"
    >
      <section
        aria-labelledby="billing-title"
        className="grid content-start gap-5"
      >
        <h2 id="billing-title" className="text-xl font-semibold">
          Billing details
        </h2>
        <AddressFields
          prefix="billing"
          settings={settings}
          countries={settings.countries}
          value={value}
          withContact
          onDestinationChange={(d) => {
            billingDest.current = d;
            // Доставка считается по платёжному адресу, только если отдельный не указан.
            // Shipping is calculated from the billing address only when no separate one is given.
            if (!shipToDifferent) recalc(false);
          }}
        />

        {needsShipping && (
          // form-shipping.php: галочка и отдельный адрес доставки.
          // form-shipping.php: the checkbox and a separate shipping address.
          <div className="grid gap-4">
            <label className="flex items-center gap-2 text-lg font-semibold">
              <input
                type="checkbox"
                name="ship_to_different_address"
                checked={shipToDifferent}
                onChange={(e) => {
                  setShipToDifferent(e.target.checked);
                  if (e.target.checked ? shippingDest.current : true) recalc(e.target.checked);
                }}
                className="size-4 accent-primary"
              />
              Ship to a different address?
            </label>
            {shipToDifferent && (
              <AddressFields
                prefix="shipping"
                settings={settings}
                countries={Object.keys(settings.shippingCountries).length ? settings.shippingCountries : settings.countries}
                value={shippingValue}
                onDestinationChange={(d) => {
                  shippingDest.current = d;
                  recalc(true);
                }}
              />
            )}
          </div>
        )}

        <div className="grid gap-2">
          <Label htmlFor="order_comments">Order notes</Label>
          <Textarea
            id="order_comments"
            name="order_comments"
            rows={3}
            placeholder="Notes about your order, e.g. special notes for delivery."
            defaultValue={values.order_comments}
          />
        </div>
      </section>

      <aside
        aria-labelledby="order-title"
        className="grid content-start gap-5 lg:sticky lg:top-20 lg:self-start"
      >
        <h2 id="order-title" className="text-xl font-semibold">
          Your order
        </h2>
        {/* Пока WooCommerce пересчитывает доставку — итоги приглушены (как блок-оверлей WooCommerce). */}
        {/* While WooCommerce recalculates shipping, totals are dimmed (like the WooCommerce blockUI overlay). */}
        <div className={cn("transition-opacity", recalculating && "pointer-events-none opacity-50")}>{summary}</div>

        {/* Способ оплаты — #payment в WooCommerce. */}
        {/* Payment method — #payment in WooCommerce. */}
        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm font-semibold">Payment method</legend>
          {settings.paymentMethods.length === 0 ? (
            <p
              role="alert"
              className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-300"
            >
              The shop has no payment methods enabled. Owner: see
              WooCommerce → Settings → Payments.
            </p>
          ) : (
            settings.paymentMethods.map((m) => (
              <label
                key={m.id}
                className={cn(
                  "grid cursor-pointer gap-1 rounded-lg border p-3 transition-colors",
                  payment === m.id
                    ? "border-primary bg-muted/50"
                    : "hover:bg-muted/30",
                )}
              >
                <span className="flex items-center gap-2 text-sm font-medium">
                  <input
                    type="radio"
                    name="payment_method"
                    value={m.id}
                    checked={payment === m.id}
                    onChange={() => setPayment(m.id)}
                    required
                    className="accent-primary"
                  />
                  {m.title}
                </span>
                {payment === m.id && m.description && (
                  <span
                    className="pl-6 text-xs text-muted-foreground"
                    dangerouslySetInnerHTML={{ __html: m.description }}
                  />
                )}
              </label>
            ))
          )}
        </fieldset>

        {settings.privacyHtml && (
          <div
            className="text-xs text-muted-foreground [&_a]:underline"
            dangerouslySetInnerHTML={{ __html: settings.privacyHtml }}
          />
        )}
        {settings.terms && (
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              name="terms"
              required
              className="mt-0.5 accent-primary"
            />
            <input type="hidden" name="terms_required" value="1" />
            <span>
              I have read and agree to the website{" "}
              <Link
                href={settings.terms.href}
                target="_blank"
                className="underline underline-offset-4"
              >
                {settings.terms.title}
              </Link>{" "}
              *
            </span>
          </label>
        )}

        <div aria-live="polite">
          {state.status === "error" && (
            <p
              role="alert"
              className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
            >
              {state.message}
            </p>
          )}
        </div>

        <TurnstileField resetKey={state} />
        <Button
          type="submit"
          size="lg"
          variant="cta"
          className="h-11 w-full"
          disabled={pending || !payment}
        >
          {pending ? (
            <LoaderCircleIcon className="animate-spin" />
          ) : (
            <LockIcon />
          )}
          {pending ? "Placing order…" : "Place order"}
        </Button>
      </aside>
    </form>
  );
}
