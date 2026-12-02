import Link from "next/link";

import { AccountLayout, AuthScreen } from "@/components/account/account-layout";
import {
  AccountPage,
  accountMetadata,
} from "@/components/account/account-page";
import { getCustomer, type Address } from "@/lib/woo/account";
import { getCheckoutSettings } from "@/lib/woo/checkout";

/**
 * /my-account/edit-address — оба адреса карточками (my-address.php).
 *
 * /my-account/edit-address — both addresses as cards (my-address.php).
 */
export const metadata = accountMetadata("Addresses");

export default function AddressesPage() {
  return (
    <AccountPage>
      <Content />
    </AccountPage>
  );
}

async function Content() {
  const customer = await getCustomer();
  if (!customer) return <AuthScreen next="/my-account/edit-address" />;
  const { data: settings } = await getCheckoutSettings();
  const format = (a: Address) =>
    [
      [a.first_name, a.last_name].filter(Boolean).join(" "),
      a.company,
      [a.address_1, a.address_2].filter(Boolean).join(", "),
      [a.postcode, a.city, settings.states[a.country]?.[a.state] ?? a.state]
        .filter(Boolean)
        .join(", "),
      settings.countries[a.country] ?? a.country,
    ].filter(Boolean);

  return (
    <AccountLayout active="edit-address" title="Addresses">
      <p className="text-sm text-muted-foreground">
        The following addresses will be used on the checkout page by default.
      </p>
      <div className="grid gap-6 sm:grid-cols-2">
        {(
          [
            ["billing", "Billing address"],
            ["shipping", "Shipping address"],
          ] as const
        ).map(([type, title]) => {
          const lines = customer[type].address_1 ? format(customer[type]) : [];
          return (
            <section
              key={type}
              className="grid content-start gap-3 rounded-xl border p-5"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold">{title}</h3>
                <Link
                  href={`/my-account/edit-address/${type}`}
                  className="text-sm text-primary underline-offset-4 hover:underline"
                >
                  {lines.length ? "Edit" : "Add"}
                </Link>
              </div>
              {lines.length ? (
                <address className="text-sm not-italic leading-relaxed">
                  {lines.map((l) => (
                    <div key={l}>{l}</div>
                  ))}
                </address>
              ) : (
                <p className="text-sm text-muted-foreground">
                  You have not set up this type of address yet.
                </p>
              )}
            </section>
          );
        })}
      </div>
    </AccountLayout>
  );
}
