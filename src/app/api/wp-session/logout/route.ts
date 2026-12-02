import { cookies } from "next/headers";
import { type NextRequest, NextResponse } from "next/server";

import { STAFF_COOKIE, STAFF_UI_COOKIE } from "@/lib/security/staff-token";
import { WP_URL } from "@/lib/wp/config";

/**
 * GET /api/wp-session/logout?next=… — убрать админ-бар (удалить cookie). next — только wp-login.php нашего WP
 * («Выйти» в баре: сначала гасим бар здесь, потом выход из WordPress). Иначе — на главную.
 *
 * GET /api/wp-session/logout?next=… — remove the admin bar (delete the cookies). next — only our WP's wp-login.php
 * ("Log Out" in the bar: first we drop the bar here, then log out of WordPress). Otherwise — the home page.
 */
export async function GET(request: NextRequest) {
  const jar = await cookies();
  jar.delete(STAFF_COOKIE);
  jar.delete(STAFF_UI_COOKIE);
  const next = request.nextUrl.searchParams.get("next") ?? "";
  const target = next.startsWith(`${WP_URL}/wp-login.php?`) ? next : new URL("/", request.url).toString();
  return NextResponse.redirect(target, 303);
}
