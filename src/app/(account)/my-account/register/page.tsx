import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { AccountPage, accountMetadata } from "@/components/account/account-page";
import { RegisterForm } from "@/components/account/auth-forms";
import { getAuthSettings, getCustomer } from "@/lib/woo/account";

/**
 * /my-account/register — регистрация покупателя отдельной страницей (вход — на /my-account).
 * Регистрация выключена в WooCommerce («Учётные записи и конфиденциальность») → 404, как будто страницы нет.
 * Уже вошёл → в «Мой аккаунт».
 *
 * /my-account/register — customer registration as a separate page (login lives at /my-account).
 * Registration disabled in WooCommerce ("Accounts & Privacy") → 404, as if there's no such page.
 * Already logged in → to "My account".
 */
export const metadata = accountMetadata("Create an account");

export default function RegisterPage() {
  return (
    <AccountPage>
      <Content />
    </AccountPage>
  );
}

async function Content() {
  const [settings, customer] = await Promise.all([getAuthSettings(), getCustomer()]);
  if (!settings.registration) notFound();
  if (customer) redirect("/my-account");
  return (
    <div className="mx-auto grid w-full max-w-sm gap-4">
      <div className="rounded-xl border p-5 sm:p-6">
        <RegisterForm askUsername={!settings.generateUsername} askPassword={!settings.generatePassword} />
      </div>
      <p className="text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href="/my-account" className="font-medium text-foreground underline underline-offset-4">
          Log in
        </Link>
      </p>
    </div>
  );
}
