import { cookies } from "next/headers";
import { type NextRequest, NextResponse } from "next/server";

import { safePath, secureCookies } from "@/lib/security/safe-path";
import { STAFF_COOKIE, STAFF_UI_COOKIE, verifyStaffToken } from "@/lib/security/staff-token";

/**
 * GET /api/wp-session?t=<StaffToken>&to=/path — вход в «режим редактора» по ссылке из wp-admin.
 * Подпись верна → httpOnly-cookie с токеном (до его срока) и редирект на страницу. Неверна — просто на страницу.
 *
 * GET /api/wp-session?t=<StaffToken>&to=/path — "editor mode" via a link from wp-admin.
 * Valid signature → an httpOnly cookie with the token (until it expires) and a redirect to the page. Invalid — just the page.
 */
export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("t") ?? undefined;
  const to = safePath(decodeURIComponent(request.nextUrl.searchParams.get("to") ?? "/"));
  const payload = verifyStaffToken(token);
  if (payload) {
    const maxAge = Math.max(0, payload.exp - Math.floor(Date.now() / 1000));
    const jar = await cookies();
    const base = { sameSite: "lax" as const, secure: secureCookies(), path: "/", maxAge };
    jar.set(STAFF_COOKIE, token!, { ...base, httpOnly: true });
    jar.set(STAFF_UI_COOKIE, "1", base);
  }
  // Токен не оставляем в адресной строке/истории. / Don't leave the token in the address bar/history.
  return NextResponse.redirect(new URL(to, request.url), 303);
}
