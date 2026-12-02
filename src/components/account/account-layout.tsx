import { LogOutIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { logoutAction } from "@/lib/actions/account";
import { cn } from "@/lib/utils";
import { getAuthSettings, type Customer } from "@/lib/woo/account";

import { LoginForm } from "./auth-forms";

/**
 * Пункты меню «Моего аккаунта» — как wc_get_account_menu_items().
 *
 * "My account" menu items — like wc_get_account_menu_items().
 */
const NAV = [
  { key: "dashboard", label: "Dashboard", href: "/my-account" },
  { key: "orders", label: "Orders", href: "/my-account/orders" },
  { key: "downloads", label: "Downloads", href: "/my-account/downloads" },
  { key: "edit-address", label: "Addresses", href: "/my-account/edit-address" },
  {
    key: "edit-account",
    label: "Account details",
    href: "/my-account/edit-account",
  },
] as const; // as const — литеральные типы ключей / literal key types

// Тип выводится из данных: "dashboard" | "orders" | … — добавили пункт, тип обновился сам.
// The type is derived from the data: "dashboard" | "orders" | … — add an item and it updates itself.

export type AccountSection = (typeof NAV)[number]["key"];

/**
 * Каркас раздела: меню слева (navigation.php), контент справа.
 *
 * Section shell: menu on the left (navigation.php), content on the right.
 */
export function AccountLayout({
  active,
  title,
  children,
}: {
  active: AccountSection;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="grid gap-8 md:grid-cols-[14rem_minmax(0,1fr)]">
      <nav aria-label="My account" className="grid content-start gap-1">
        {NAV.map((item) => (
          <Link
            key={item.key}
            href={item.href}
            aria-current={item.key === active ? "page" : undefined}
            className={cn(
              "rounded-lg px-3 py-2 text-sm transition-colors hover:bg-muted",
              item.key === active && "bg-muted font-semibold",
            )}
          >
            {item.label}
          </Link>
        ))}
        {/* Выход — POST-форма (Server Action), а не ссылка: GET-ссылку мог бы «нажать» чужой сайт. */}
        {/* Logout is a POST form (Server Action), not a link: a GET link could be "clicked" by another site. */}
        <form action={logoutAction}>
          <button
            type="submit"
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <LogOutIcon className="size-4" /> Log out
          </button>
        </form>
      </nav>
      <section
        aria-labelledby="account-title"
        className="grid content-start gap-6"
      >
        <h2
          id="account-title"
          className="text-2xl font-semibold tracking-tight"
        >
          {title}
        </h2>
        {children}
      </section>
    </div>
  );
}

/**
 * Не вошёл — вход и (если разрешено в WooCommerce) регистрация рядом, как form-login.php.
 *
 * Not logged in — login and (if WooCommerce allows it) registration side by side, like form-login.php.
 *
 * async-компонент — это Server Component: можно прямо await данные, как в PHP-шаблоне.
 *
 * An async component is a Server Component: you can await data directly, like in a PHP template.
 */
export async function AuthScreen({
  next = "/my-account",
  notice,
}: {
  next?: string;
  notice?: string;
}) {
  const settings = await getAuthSettings();
  return (
    <div className="grid gap-6">
      {notice && (
        <p
          role="status"
          className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300"
        >
          {notice}
        </p>
      )}
      {/* Вход и регистрация — на разных страницах: одна форма и одна капча на экран, у каждой свой адрес
          (/my-account и /my-account/register), как в WooCommerce Blocks. */}
      {/* Login and registration on separate pages: one form and one captcha per screen, each with its own URL
          (/my-account and /my-account/register), like WooCommerce Blocks. */}
      <div className="mx-auto grid w-full max-w-sm gap-4">
        <div className="rounded-xl border p-5 sm:p-6">
          <LoginForm next={next} />
        </div>
        {settings.registration && (
          <p className="text-center text-sm text-muted-foreground">
            New customer?{" "}
            <Link
              href={`/my-account/register${next !== "/my-account" ? `?next=${encodeURIComponent(next)}` : ""}`}
              className="font-medium text-foreground underline underline-offset-4"
            >
              Create an account
            </Link>
          </p>
        )}
      </div>
    </div>
  );
}

/**
 * Приветствие на панели (dashboard.php).
 *
 * Dashboard greeting (dashboard.php).
 */
export function Dashboard({ customer }: { customer: Customer }) {
  const name = customer.display_name || customer.first_name || customer.email;
  return (
    <div className="grid gap-3 text-sm leading-relaxed">
      {/* Как dashboard.php: «Hello X (not X? Log out)» — выход прямо из приветствия. */}
      {/* Like dashboard.php: "Hello X (not X? Log out)" — log out right from the greeting. */}
      <form action={logoutAction}>
        Hello <strong>{name}</strong> (not <strong>{name}</strong>?{" "}
        <button type="submit" className="underline underline-offset-4">
          Log out
        </button>
        )
      </form>
      <p className="text-muted-foreground">
        From your account dashboard you can view your{" "}
        <Link
          href="/my-account/orders"
          className="underline underline-offset-4"
        >
          recent orders
        </Link>
        , manage your{" "}
        <Link
          href="/my-account/edit-address"
          className="underline underline-offset-4"
        >
          shipping and billing addresses
        </Link>
        , and{" "}
        <Link
          href="/my-account/edit-account"
          className="underline underline-offset-4"
        >
          edit your password and account details
        </Link>
        .
      </p>
    </div>
  );
}
