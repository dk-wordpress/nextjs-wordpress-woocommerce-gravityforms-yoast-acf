"use server";

/**
 * Ввод пароля к защищённой записи — как форма wp-login.php?action=postpass.
 * WP ставит cookie wp-postpass_HASH на 10 дней; мы — свою httpOnly-cookie на запись.
 *
 * Entering the password for a protected post — like the wp-login.php?action=postpass form.
 * WP sets a wp-postpass_HASH cookie for 10 days; we set our own httpOnly cookie per post.
 */

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { postPassCookie, sealPostPassword } from "@/lib/wp/post-password";
import { fetchProtectedContent } from "@/lib/wp/rest";
import { safePath, secureCookies } from "@/lib/security/safe-path";
import { TURNSTILE_ERROR, verifyTurnstile } from "@/lib/security/turnstile";
import { allowAction } from "@/lib/security/limit-action";
import { RATE_LIMIT_ERROR } from "@/lib/security/rate-limit";

export type PostPasswordState = { error: string | null };

export async function unlockPostAction(
  postId: number,
  path: string,
  _prev: PostPasswordState,
  form: FormData,
): Promise<PostPasswordState> {
  // postId из .bind() — от клиента: идёт в путь запроса и в имя cookie. / postId from .bind() — goes into the request path and the cookie name.
  if (!Number.isInteger(postId) || postId <= 0) return { error: "Unknown post." };
  const password = String(form.get("post_password") ?? "");
  if (!password) return { error: "Please enter the password." };
  if (!(await allowAction("postPassword"))) return { error: RATE_LIMIT_ERROR };
  if (!(await verifyTurnstile(form))) return { error: TURNSTILE_ERROR };

  // Пароль проверяет WordPress: неверный → null. / WordPress checks the password: wrong → null.
  const content = await fetchProtectedContent(postId, password);
  if (content === null) return { error: "Incorrect password. Please try again." };

  // В cookie — зашифрованный пароль, не открытый текст. / The cookie holds the encrypted password, not plain text.
  (await cookies()).set(postPassCookie(postId), sealPostPassword(postId, password), {
    httpOnly: true, // JS страницы cookie не прочитает / page JS can't read the cookie
    sameSite: "lax",
    secure: secureCookies(),
    path: "/",
    maxAge: 10 * 24 * 60 * 60, // 10 дней, как в WP / 10 days, like WP
  });
  // Безопасный внутренний путь (не даём увести на чужой сайт). / A safe internal path (no open redirect).
  redirect(safePath(path));
}
