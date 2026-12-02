"use server";

/**
 * Server Actions «Моего аккаунта»: вход, регистрация, выход, сброс пароля, сохранение данных.
 * Пароль проходит через наш сервер в WP и нигде не сохраняется; проверяет его только WordPress.
 *
 * "My account" Server Actions: login, registration, logout, password reset, saving details.
 * The password passes through our server to WP and is never stored; only WordPress checks it.
 */

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { AccountError, CUSTOMER_COOKIE, accountFetch, customerToken, type AddressType } from "@/lib/woo/account";
import { SITE_URL } from "@/lib/wp/config";
import { safePath, secureCookies } from "@/lib/security/safe-path";
import { TURNSTILE_ERROR, verifyTurnstile } from "@/lib/security/turnstile";
import { clientIp } from "@/lib/security/client-ip";
import { allowAction } from "@/lib/security/limit-action";
import { RATE_LIMIT_ERROR } from "@/lib/security/rate-limit";

export type AccountFormState =
  | { status: "idle" }
  | { status: "success"; message: string }
  | { status: "error"; message: string; values?: Record<string, string> };

const field = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

/** IP посетителя — для ограничения попыток входа в WP (иначе все попытки были бы с IP сервера). / Visitor IP — for limiting login attempts in WP (otherwise every attempt would come from the server IP). */
async function visitorIp(): Promise<string> {
  return clientIp();
}

async function saveSession(token: string, expires: number) {
  (await cookies()).set(CUSTOMER_COOKIE, token, {
    httpOnly: true, // JS страницы токен не прочитает (XSS не украдёт сессию) / page JS can't read the token (XSS can't steal the session)
    sameSite: "lax",
    secure: secureCookies(),
    path: "/",
    expires: new Date(expires * 1000),
  });
}

/** Безопасный внутренний путь для возврата после входа (не даём увести на чужой сайт). / A safe internal path to return to after login (no redirecting to another site). */
function safeNext(raw: string): string {
  return safePath(raw, "/my-account");
}

function errorMessage(err: unknown): string {
  return err instanceof AccountError && err.status !== undefined && err.status < 500
    ? err.message
    : "Something went wrong. Please try again.";
}

export async function loginAction(_prev: AccountFormState, form: FormData): Promise<AccountFormState> {
  const login = field(form, "username");
  const password = String(form.get("password") ?? ""); // пароль не trim'им / don't trim the password
  if (!login || !password) return { status: "error", message: "Please enter your username and password.", values: { username: login } };
  if (!(await allowAction("login"))) return { status: "error", message: RATE_LIMIT_ERROR, values: { username: login } };
  if (!(await verifyTurnstile(form))) return { status: "error", message: TURNSTILE_ERROR, values: { username: login } };
  try {
    const r = await accountFetch<{ token: string; expires: number }>("/auth/login", {
      method: "POST",
      body: { login, password, remember: form.get("rememberme") === "on", ip: await visitorIp() },
    });
    await saveSession(r.token, r.expires);
  } catch (err) {
    return { status: "error", message: errorMessage(err), values: { username: login } };
  }
  // redirect() в Server Action — как wp_safe_redirect() + exit: дальше код не выполняется.
  // redirect() in a Server Action is like wp_safe_redirect() + exit: no code runs after it.
  redirect(safeNext(field(form, "next")));
}

export async function registerAction(_prev: AccountFormState, form: FormData): Promise<AccountFormState> {
  const email = field(form, "email");
  const values = { email, username: field(form, "username") };
  if (!(await allowAction("register"))) return { status: "error", message: RATE_LIMIT_ERROR, values };
  if (!(await verifyTurnstile(form))) return { status: "error", message: TURNSTILE_ERROR, values };
  try {
    const r = await accountFetch<{ token: string; expires: number }>("/auth/register", {
      method: "POST",
      body: { email, username: values.username, password: String(form.get("password") ?? "") },
    });
    await saveSession(r.token, r.expires);
  } catch (err) {
    return { status: "error", message: errorMessage(err), values };
  }
  redirect("/my-account");
}

export async function logoutAction() {
  const token = await customerToken();
  if (token) {
    // Уничтожаем сессию в WP (как wp_logout) — токен больше нигде не сработает.
    // Destroy the session in WP (like wp_logout) — the token won't work anywhere anymore.
    await accountFetch("/auth/logout", { method: "POST", token }).catch(() => {});
  }
  (await cookies()).delete(CUSTOMER_COOKIE);
  redirect("/my-account");
}

export async function lostPasswordAction(_prev: AccountFormState, form: FormData): Promise<AccountFormState> {
  const login = field(form, "user_login");
  if (!login) return { status: "error", message: "Please enter a username or email address." };
  if (!(await allowAction("lostPassword"))) return { status: "error", message: RATE_LIMIT_ERROR };
  if (!(await verifyTurnstile(form))) return { status: "error", message: TURNSTILE_ERROR };
  try {
    await accountFetch("/auth/lost-password", {
      method: "POST",
      // Ссылка в письме поведёт на нашу страницу, а не на wp-login.php.
      // The link in the email points to our page, not wp-login.php.
      body: { login, reset_url: `${SITE_URL}/my-account/reset-password` },
    });
  } catch (err) {
    return { status: "error", message: errorMessage(err) };
  }
  // Один ответ для всех: не подсказываем, есть ли такой аккаунт.
  // The same answer for everyone: we don't reveal whether the account exists.
  return {
    status: "success",
    message: "If an account with that username or email exists, we have sent a password reset link. Please check your email.",
  };
}

export async function resetPasswordAction(_prev: AccountFormState, form: FormData): Promise<AccountFormState> {
  if (!(await allowAction("lostPassword"))) return { status: "error", message: RATE_LIMIT_ERROR };
  const password = String(form.get("password_1") ?? "");
  if (password !== String(form.get("password_2") ?? "")) return { status: "error", message: "Passwords do not match." };
  try {
    await accountFetch("/auth/reset-password", {
      method: "POST",
      body: { login: field(form, "login"), key: field(form, "key"), password },
    });
  } catch (err) {
    return { status: "error", message: errorMessage(err) };
  }
  redirect("/my-account?password-reset=1");
}

/** Сессия протухла во время действия — чистим cookie и ведём на вход. / Session expired during the action — clear the cookie and go to login. */
async function requireToken(): Promise<string> {
  const token = await customerToken();
  if (!token) redirect("/my-account");
  return token;
}

async function onSessionError(err: unknown) {
  if (err instanceof AccountError && err.status === 401) {
    (await cookies()).delete(CUSTOMER_COOKIE);
    redirect("/my-account");
  }
}

export async function saveDetailsAction(_prev: AccountFormState, form: FormData): Promise<AccountFormState> {
  if (!(await allowAction("login"))) return { status: "error", message: RATE_LIMIT_ERROR };
  const token = await requireToken();
  const newPassword = String(form.get("password_1") ?? "");
  if (newPassword && newPassword !== String(form.get("password_2") ?? "")) {
    return { status: "error", message: "New passwords do not match." };
  }
  try {
    const r = await accountFetch<{ token?: string; expires?: number }>("/account/details", {
      method: "POST",
      token,
      body: {
        first_name: field(form, "first_name"),
        last_name: field(form, "last_name"),
        display_name: field(form, "display_name"),
        email: field(form, "email"),
        password_current: String(form.get("password_current") ?? ""),
        password_new: newPassword,
      },
    });
    // Смена пароля завершает все сессии — WP выдал новый токен для этой.
    // Changing the password ends all sessions — WP issued a new token for this one.
    if (r.token && r.expires) await saveSession(r.token, r.expires);
  } catch (err) {
    await onSessionError(err);
    return { status: "error", message: errorMessage(err) };
  }
  refresh();
  return { status: "success", message: "Account details changed successfully." };
}

export async function saveAddressAction(
  type: AddressType,
  _prev: AccountFormState,
  form: FormData,
): Promise<AccountFormState> {
  // Аргументы из .bind() приходят от клиента как есть — TS-тип в рантайме ничего не проверяет.
  // Без этой проверки "../../wp/v2/users/me" ушёл бы в путь запроса к WP (path traversal).
  // Arguments from .bind() arrive from the client as-is — the TS type checks nothing at runtime.
  // Without this check "../../wp/v2/users/me" would end up in the WP request path (path traversal).
  if (type !== "billing" && type !== "shipping") return { status: "error", message: "Unknown address type." };
  const token = await requireToken();
  const body = Object.fromEntries(
    ["first_name", "last_name", "company", "address_1", "address_2", "city", "state", "postcode", "country", "phone", "email"].map(
      (k) => [k, field(form, k)],
    ),
  );
  try {
    await accountFetch(`/account/address/${type}`, { method: "POST", token, body });
  } catch (err) {
    await onSessionError(err);
    return { status: "error", message: errorMessage(err), values: body };
  }
  refresh();
  return { status: "success", message: "Address changed successfully." };
}
