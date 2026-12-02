import Link from "next/link";

import {
  AccountPage,
  accountMetadata,
} from "@/components/account/account-page";
import { ResetPasswordForm } from "@/components/account/auth-forms";

/**
 * /my-account/reset-password?key=…&login=… — сюда ведёт ссылка из письма (form-reset-password.php).
 * Ключ проверяет WordPress при отправке (check_password_reset_key).
 *
 * /my-account/reset-password?key=…&login=… — the link from the email lands here (form-reset-password.php).
 * WordPress validates the key on submit (check_password_reset_key).
 */
export const metadata = accountMetadata("Reset password");

// PageProps<"/маршрут"> — глобальный тип, который Next генерирует из структуры папок:
// params и searchParams в нём — Promise (Next 15+), их нужно await.
// PageProps<"/route"> is a global type Next generates from the folder structure:
// params and searchParams are Promises (Next 15+) and must be awaited.
export default function ResetPasswordPage(
  props: PageProps<"/my-account/reset-password">,
) {
  return (
    <AccountPage>
      <Content searchParams={props.searchParams} />
    </AccountPage>
  );
}

async function Content({
  searchParams,
}: {
  searchParams: PageProps<"/my-account/reset-password">["searchParams"];
}) {
  const sp = await searchParams;
  const key = typeof sp.key === "string" ? sp.key : "";
  const login = typeof sp.login === "string" ? sp.login : "";
  if (!key || !login) {
    return (
      <p className="text-sm">
        This password reset link is incomplete.{" "}
        <Link
          href="/my-account/lost-password"
          className="underline underline-offset-4"
        >
          Request a new one
        </Link>
        .
      </p>
    );
  }
  return <ResetPasswordForm login={login} resetKey={key} />;
}
