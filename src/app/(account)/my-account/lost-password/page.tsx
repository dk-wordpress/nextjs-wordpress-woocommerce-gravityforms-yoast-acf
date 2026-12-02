import { LostPasswordForm } from "@/components/account/auth-forms";
import { accountMetadata } from "@/components/account/account-page";

/**
 * /my-account/lost-password — запрос ссылки на сброс пароля (form-lost-password.php).
 *
 * /my-account/lost-password — request a password reset link (form-lost-password.php).
 */
export const metadata = accountMetadata("Lost password");

export default function LostPasswordPage() {
  return (
    <div className="container mx-auto grid gap-6 px-4 py-8">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
        Lost password
      </h1>
      <LostPasswordForm />
    </div>
  );
}
