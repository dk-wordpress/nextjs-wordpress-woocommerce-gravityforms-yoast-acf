import "server-only";

import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/** Имя cookie с паролем к записи. / Cookie name holding a post's password. */
export const postPassCookie = (postId: number) => `wp_postpass_${postId}`;

/*
 * Пароль записи нужен нам в открытом виде (REST WP принимает ?password=), поэтому HMAC не подходит —
 * шифруем AES-256-GCM. В cookie больше нет пароля открытым текстом: утечка cookie (лог, расширение браузера)
 * не раскрывает сам пароль. postId — «доп. данные» GCM: cookie одной записи не подойдёт к другой.
 * Как в WP: там в wp-postpass_ лежит хэш, а не пароль.
 *
 * We need the post password in clear (WP REST takes ?password=), so HMAC won't do — we encrypt with
 * AES-256-GCM. The cookie no longer holds the password in plain text: a leaked cookie (a log, a browser
 * extension) doesn't reveal the password itself. postId is GCM "additional data": one post's cookie won't
 * fit another. Like WP, whose wp-postpass_ cookie holds a hash, not the password.
 */
function key(): Buffer {
  const secret = process.env.REVALIDATE_SECRET || process.env.WP_APP_PASSWORD || process.env.WP_URL || "";
  return createHash("sha256").update("headless-postpass|" + secret).digest();
}

export function sealPostPassword(postId: number, password: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(Buffer.from(String(postId)));
  const data = Buffer.concat([cipher.update(password, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString("base64url")).join(".");
}

/** null — cookie подделана, от другой записи или старого формата. / null — tampered, from another post or an old format. */
export function openPostPassword(postId: number, sealed: string | undefined): string | null {
  const parts = sealed?.split(".");
  if (!parts || parts.length !== 3 || sealed!.length > 2048) return null;
  try {
    const [iv, tag, data] = parts.map((p) => Buffer.from(p, "base64url"));
    const decipher = createDecipheriv("aes-256-gcm", key(), iv);
    decipher.setAAD(Buffer.from(String(postId)));
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
