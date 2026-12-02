import Link from "next/link";
import { notFound } from "next/navigation";

import { AccountLayout, AuthScreen } from "@/components/account/account-layout";
import {
  AccountPage,
  accountMetadata,
} from "@/components/account/account-page";
import { AddressForm } from "@/components/account/account-forms";
import { getCustomer } from "@/lib/woo/account";
import { getCheckoutSettings } from "@/lib/woo/checkout";

/**
 * /my-account/edit-address/billing | shipping — форма адреса (form-edit-address.php).
 *
 * /my-account/edit-address/billing | shipping — address form (form-edit-address.php).
 */
export const metadata = accountMetadata("Edit address");

// generateStaticParams — какие значения [type] собрать при билде (как заранее прогреть кэш страниц).
// generateStaticParams — which [type] values to build ahead of time (like pre-warming a page cache).
export function generateStaticParams() {
  return [{ type: "billing" }, { type: "shipping" }];
}

export default function EditAddressPage(
  props: PageProps<"/my-account/edit-address/[type]">,
) {
  return (
    <AccountPage>
      <Content params={props.params} />
    </AccountPage>
  );
}

async function Content({
  params,
}: {
  params: PageProps<"/my-account/edit-address/[type]">["params"];
}) {
  const { type } = await params;
  // notFound() бросает специальную ошибку → Next отдаёт 404 (как $wp_query->set_404() в WP).
  // После этой проверки TypeScript сужает type до "billing" | "shipping".
  // notFound() throws a special error → Next renders a 404 (like $wp_query->set_404() in WP).
  // After this check TypeScript narrows type to "billing" | "shipping".
  if (type !== "billing" && type !== "shipping") notFound();
  const customer = await getCustomer();
  if (!customer)
    return <AuthScreen next={`/my-account/edit-address/${type}`} />;
  const { data: settings } = await getCheckoutSettings();
  return (
    <AccountLayout
      active="edit-address"
      title={type === "billing" ? "Billing address" : "Shipping address"}
    >
      <Link
        href="/my-account/edit-address"
        className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
      >
        ← All addresses
      </Link>
      <AddressForm
        type={type}
        address={
          // Как WooCommerce: пустой e-mail платёжного адреса = e-mail аккаунта.
          // Like WooCommerce: an empty billing e-mail falls back to the account e-mail.
          { ...customer[type], email: customer[type].email || customer.email }
        }
        settings={settings}
      />
    </AccountLayout>
  );
}
