import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Проверка StaffToken от плагина (App/Support/StaffToken.php): подпись HMAC-SHA256 и срок.
 * Ключ выводится из REVALIDATE_SECRET тем же способом, что в PHP: hash_hmac('sha256', 'headless-staff-bar', secret).
 * Токен не даёт доступа к данным — по нему фронт только показывает админ-бар со ссылками в wp-admin.
 *
 * Verifying the plugin's StaffToken (App/Support/StaffToken.php): the HMAC-SHA256 signature and the expiry.
 * The key is derived from REVALIDATE_SECRET exactly as in PHP: hash_hmac('sha256', 'headless-staff-bar', secret).
 * The token grants no data access — the frontend only shows an admin bar with links into wp-admin.
 */
export interface StaffPayload {
  uid: number;
  name: string;
  avatar: string;
  caps: { posts: boolean; pages: boolean; terms: boolean; products: boolean; users: boolean };
  admin: string;
  profile: string;
  logout: string;
  exp: number;
}

export const STAFF_COOKIE = "wp_staff";
/** Не httpOnly: клиенту — «есть ли смысл спрашивать /api/admin-bar». / Not httpOnly: tells the client whether to ask /api/admin-bar. */
export const STAFF_UI_COOKIE = "wp_staff_ui";

// Свой секрет STAFF_TOKEN_SECRET (= HEADLESS_STAFF_SECRET в wp-config.php) лучше: утечка секрета вебхука
// тогда не даёт подделать бар. Без него — как раньше, из REVALIDATE_SECRET.
// Its own STAFF_TOKEN_SECRET (= HEADLESS_STAFF_SECRET in wp-config.php) is better: leaking the webhook secret
// then doesn't allow forging the bar. Without it — as before, from REVALIDATE_SECRET.
function key(): string | null {
  const secret = process.env.STAFF_TOKEN_SECRET || process.env.REVALIDATE_SECRET;
  return secret ? createHmac("sha256", secret).update("headless-staff-bar").digest("hex") : null;
}

export function verifyStaffToken(token: string | undefined, now = Date.now()): StaffPayload | null {
  const k = key();
  if (!k || !token || token.length > 4096) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig || !/^[0-9a-f]{64}$/.test(sig)) return null;
  const expected = createHmac("sha256", k).update(body).digest("hex");
  // Сравнение за постоянное время — по нему не подобрать подпись. / Constant-time comparison — no signature guessing.
  if (!timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as StaffPayload;
    return typeof payload.exp === "number" && payload.exp * 1000 > now && Number.isInteger(payload.uid) ? payload : null;
  } catch {
    return null;
  }
}
