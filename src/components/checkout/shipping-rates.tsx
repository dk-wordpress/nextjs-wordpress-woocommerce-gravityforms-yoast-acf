"use client";

import { useTransition } from "react";

import { selectShippingRate } from "@/lib/actions/checkout";

/**
 * Выбор тарифа доставки (cart-shipping.php). Тарифы считает WooCommerce по адресу и зонам доставки;
 * выбор — POST /cart/select-shipping-rate, затем страница перерисуется с новым итогом.
 *
 * Shipping rate selection (cart-shipping.php). WooCommerce calculates rates from the address and shipping zones;
 * selecting one does POST /cart/select-shipping-rate, then the page re-renders with the new total.
 */
export function ShippingRates({
  packages,
}: {
  packages: {
    id: number;
    name: string;
    rates: { id: string; label: string; selected: boolean }[];
  }[];
}) {
  const [pending, start] = useTransition();
  return (
    <div className={pending ? "opacity-60" : undefined}>
      {packages.map((pkg) => (
        <fieldset key={pkg.id} className="grid gap-1.5">
          <legend className="mb-1 text-sm font-semibold">
            {pkg.name || "Shipping"}
          </legend>
          {pkg.rates.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              There are no shipping options available for this address.
            </p>
          ) : (
            pkg.rates.map((r) => (
              <label key={r.id} className="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name={`shipping_${pkg.id}`}
                  defaultChecked={r.selected}
                  disabled={pending}
                  onChange={() =>
                    start(
                      async () => void (await selectShippingRate(pkg.id, r.id)),
                    )
                  }
                  className="accent-primary"
                />
                {r.label}
              </label>
            ))
          )}
        </fieldset>
      ))}
    </div>
  );
}
