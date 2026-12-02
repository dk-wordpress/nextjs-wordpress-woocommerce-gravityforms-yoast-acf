"use server";

/**
 * Server Action — функция, которая выполняется на сервере, а вызывается из формы в браузере.
 * Аналог wp-comments-post.php: принять POST формы, передать в WP, вернуть результат.
 * Пароль от WP (Application Password) остаётся на сервере — браузер его не видит.
 *
 * A Server Action is a function that runs on the server but is called from a form in the browser.
 * The equivalent of wp-comments-post.php: accept the form POST, pass it to WP, return the result.
 * The WP password (Application Password) stays on the server — the browser never sees it.
 */

import { updateTag } from "next/cache";
import { headers } from "next/headers";

import { commentsTag, submitComment } from "@/lib/wp";
import { WpRequestError } from "@/lib/wp/errors";
import { TURNSTILE_ERROR, verifyTurnstile } from "@/lib/security/turnstile";
import { clientIp } from "@/lib/security/client-ip";
import { allowAction } from "@/lib/security/limit-action";
import { RATE_LIMIT_ERROR } from "@/lib/security/rate-limit";

/** Что форма показывает после отправки. values — чтобы не потерять введённое при ошибке. / What the form shows after submit. values — so input isn't lost on error. */
export type CommentFormState =
  | { status: "idle" }
  | { status: "success"; approved: boolean }
  | { status: "error"; message: string; values: CommentFormValues };

export interface CommentFormValues {
  author: string;
  email: string;
  url: string;
  content: string;
}

const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

// Сигнатура (prevState, formData) — требование useActionState.
// The (prevState, formData) signature is required by useActionState.
export async function submitCommentAction(
  _prev: CommentFormState,
  form: FormData,
): Promise<CommentFormState> {
  const values: CommentFormValues = {
    author: text(form, "author"),
    email: text(form, "email"),
    url: text(form, "url"),
    content: text(form, "comment"),
  };
  const postId = Number(form.get("postId"));
  // Оценка — только в форме отзыва о товаре (радиокнопки 1–5); в комментариях её нет.
  // Rating is only in the product review form (radio buttons 1–5); comments don't have it.
  const rating = Number(form.get("rating")) || undefined;
  const parentId = Number(form.get("parentId")) || 0;

  // Honeypot: скрытое поле, которое человек не видит и не заполняет, а бот — заполняет.
  // Делаем вид, что всё хорошо, и ничего не отправляем.
  // Honeypot: a hidden field that a human doesn't see or fill in, but a bot does.
  // Pretend everything is fine and send nothing.
  if (text(form, "website")) return { status: "success", approved: false };

  if (!Number.isInteger(postId) || postId <= 0) {
    return { status: "error", message: "Unknown post.", values };
  }
  if (!values.content) {
    return { status: "error", message: "Please type your comment text.", values };
  }
  if (!(await allowAction("comment"))) return { status: "error", message: RATE_LIMIT_ERROR, values };
  if (!(await verifyTurnstile(form))) return { status: "error", message: TURNSTILE_ERROR, values };

  // headers() — заголовки входящего запроса посетителя (аналог $_SERVER).
  // headers() — the visitor's incoming request headers (like $_SERVER).
  const h = await headers();
  const authorIp = await clientIp();

  try {
    const result = await submitComment({
      postId,
      parentId,
      ...values,
      authorIp,
      userAgent: h.get("user-agent") ?? "",
      rating,
    });
    // Сбросить кэш обсуждения этой записи. updateTag (в отличие от revalidateTag)
    // сразу отдаёт свежие данные — автор увидит свой комментарий в этом же ответе.
    // Purge this post's discussion cache. updateTag (unlike revalidateTag)
    // returns fresh data right away — the author sees their comment in this very response.
    // updateTag доступен только в Server Actions; в Route Handler — revalidateTag.
    // updateTag is only available in Server Actions; in a Route Handler use revalidateTag.
    if (result.approved) updateTag(commentsTag(postId));
    return { status: "success", approved: result.approved };
  } catch (err) {
    // WP сам проверил всё по настройкам обсуждения: закрыто, дубль, флуд, нет e-mail…
    // Его текст и показываем. Прочие ошибки (сеть) — общим сообщением.
    // WP itself checked everything against the discussion settings: closed, duplicate, flood, no email…
    // We show its text. Other errors (network) get a generic message.
    const status = err instanceof WpRequestError ? err.status : undefined;
    // 400 (пустые поля), 403 (закрыто), 409 (дубль), 429 (флуд) — ответы WP для посетителя.
    // 400 (empty fields), 403 (closed), 409 (duplicate), 429 (flood) — WP responses meant for the visitor.
    const message =
      status === 400 || status === 403 || status === 409 || status === 429
        ? (err as Error).message
        : "Could not submit the comment. Please try again.";
    console.warn("[comments] submission failed:", (err as Error).message);
    return { status: "error", message, values };
  }
}
