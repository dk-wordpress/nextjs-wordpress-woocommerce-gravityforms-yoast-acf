"use client";

import { LoaderCircleIcon } from "lucide-react";
import Link from "next/link";
import { useActionState, useId } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  loginAction,
  lostPasswordAction,
  registerAction,
  resetPasswordAction,
  type AccountFormState,
} from "@/lib/actions/account";
import { TurnstileField } from "@/components/security/turnstile-field";

/**
 * Формы авторизации «Моего аккаунта» — аналог form-login.php / form-lost-password.php / form-reset-password.php.
 * Отправка — Server Actions; без JS это обычные POST-формы.
 *
 * "My account" auth forms — counterparts of form-login.php / form-lost-password.php / form-reset-password.php.
 * Submission goes through Server Actions; without JS these are plain POST forms.
 */

const IDLE: AccountFormState = { status: "idle" };

// aria-live="polite": скринридер зачитает сообщение, когда оно появится.
// aria-live="polite": screen readers announce the message when it appears.
export function FormMessage({ state }: { state: AccountFormState }) {
  return (
    <div aria-live="polite">
      {state.status === "error" && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
        >
          {state.message}
        </p>
      )}
      {state.status === "success" && (
        <p
          role="status"
          className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300"
        >
          {state.message}
        </p>
      )}
    </div>
  );
}

function SubmitButton({
  pending,
  children,
}: {
  pending: boolean;
  children: React.ReactNode;
}) {
  return (
    <Button
      type="submit"
      variant="cta"
      size="lg"
      className="justify-self-start"
      disabled={pending}
    >
      {pending && <LoaderCircleIcon className="animate-spin" />}
      {children}
    </Button>
  );
}

function TextField({
  label,
  ...props
}: { label: string } & React.ComponentProps<typeof Input>) {
  const id = useId();
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>
        {label}
        {props.required && " *"}
      </Label>
      <Input id={id} {...props} />
    </div>
  );
}

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(loginAction, IDLE);
  const values = state.status === "error" ? state.values : undefined;
  return (
    <form action={action} className="grid gap-4">
      <h2 className="text-xl font-semibold">Login</h2>
      <input type="hidden" name="next" value={next} />
      <TextField
        label="Username or email address"
        name="username"
        required
        autoComplete="username"
        defaultValue={values?.username}
      />
      <TextField
        label="Password"
        name="password"
        type="password"
        required
        autoComplete="current-password"
      />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="rememberme" className="accent-primary" />{" "}
        Remember me
      </label>
      <FormMessage state={state} />
      <TurnstileField resetKey={state} />
      <SubmitButton pending={pending}>Log in</SubmitButton>
      <Link
        href="/my-account/lost-password"
        className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
      >
        Lost your password?
      </Link>
    </form>
  );
}

export function RegisterForm({
  askUsername,
  askPassword,
}: {
  askUsername: boolean;
  askPassword: boolean;
}) {
  const [state, action, pending] = useActionState(registerAction, IDLE);
  const values = state.status === "error" ? state.values : undefined;
  return (
    <form action={action} className="grid gap-4">
      <h2 className="text-xl font-semibold">Register</h2>
      {askUsername && (
        <TextField
          label="Username"
          name="username"
          required
          autoComplete="username"
          defaultValue={values?.username}
        />
      )}
      <TextField
        label="Email address"
        name="email"
        type="email"
        required
        autoComplete="email"
        defaultValue={values?.email}
      />
      {askPassword ? (
        <TextField
          label="Password"
          name="password"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
        />
      ) : (
        // «Генерировать пароль» включено в WooCommerce: ссылка на установку пароля придёт в письме.
        // "Generate password" is enabled in WooCommerce: a set-password link will arrive by email.
        <p className="text-sm text-muted-foreground">
          A link to set a new password will be sent to your email address.
        </p>
      )}
      <FormMessage state={state} />
      <TurnstileField resetKey={state} />
      <SubmitButton pending={pending}>Register</SubmitButton>
    </form>
  );
}

export function LostPasswordForm() {
  const [state, action, pending] = useActionState(lostPasswordAction, IDLE);
  return (
    <form action={action} className="grid max-w-md gap-4">
      <p className="text-sm text-muted-foreground">
        Lost your password? Please enter your username or email address. You
        will receive a link to create a new password via email.
      </p>
      <TextField
        label="Username or email address"
        name="user_login"
        required
        autoComplete="username"
      />
      <FormMessage state={state} />
      <TurnstileField resetKey={state} />
      <SubmitButton pending={pending}>Reset password</SubmitButton>
    </form>
  );
}

export function ResetPasswordForm({
  login,
  resetKey,
}: {
  login: string;
  resetKey: string;
}) {
  const [state, action, pending] = useActionState(resetPasswordAction, IDLE);
  return (
    <form action={action} className="grid max-w-md gap-4">
      <p className="text-sm text-muted-foreground">
        Enter a new password below.
      </p>
      <input type="hidden" name="login" value={login} />
      <input type="hidden" name="key" value={resetKey} />
      <TextField
        label="New password"
        name="password_1"
        type="password"
        required
        minLength={8}
        autoComplete="new-password"
      />
      <TextField
        label="Re-enter new password"
        name="password_2"
        type="password"
        required
        minLength={8}
        autoComplete="new-password"
      />
      <FormMessage state={state} />
      <SubmitButton pending={pending}>Save</SubmitButton>
    </form>
  );
}
