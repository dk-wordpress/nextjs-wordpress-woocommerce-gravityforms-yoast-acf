import { AccountLayout, AuthScreen } from "@/components/account/account-layout";
import {
  AccountPage,
  accountMetadata,
} from "@/components/account/account-page";
import { DetailsForm } from "@/components/account/account-forms";
import { getCustomer } from "@/lib/woo/account";

/**
 * /my-account/edit-account — имя, e-mail, пароль (form-edit-account.php).
 *
 * /my-account/edit-account — name, e-mail, password (form-edit-account.php).
 */
export const metadata = accountMetadata("Account details");

export default function EditAccountPage() {
  return (
    <AccountPage>
      <Content />
    </AccountPage>
  );
}

async function Content() {
  const customer = await getCustomer();
  if (!customer) return <AuthScreen next="/my-account/edit-account" />;
  return (
    <AccountLayout active="edit-account" title="Account details">
      <DetailsForm customer={customer} />
    </AccountLayout>
  );
}
