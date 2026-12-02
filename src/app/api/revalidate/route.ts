import { revalidateTag } from "next/cache";

import { bumpRouteEpoch } from "@/lib/cache/route-epoch";
import type { NextRequest } from "next/server";

import { parseTags, secretMatches } from "@/lib/revalidate";

/**
 * POST /api/revalidate — вебхук плагина Headless из WordPress.
 * Заголовок X-Headless-Secret, тело { tags: ["wp-content", "product-hoodie", …] }.
 *
 * Аналогия с WP: как очистка LiteSpeed Cache по save_post — только кэш живёт тут, в Next.
 * revalidateTag(tag, { expire: 0 }) — данные устаревают сразу: следующий посетитель
 * получит свежую версию, а не старую копию (updateTag в Route Handler недоступен).
 *
 * POST /api/revalidate — the webhook of the Headless plugin in WordPress.
 * Header X-Headless-Secret, body { tags: ["wp-content", "product-hoodie", …] }.
 *
 * WP analogy: like LiteSpeed Cache purging on save_post — except the cache lives here, in Next.
 * revalidateTag(tag, { expire: 0 }) expires data immediately: the next visitor
 * gets a fresh version, not a stale copy (updateTag isn't available in a Route Handler).
 */
// Route Handler (route.ts) — это «голый» HTTP-эндпоинт без React, как register_rest_route() в WP.
// Имя экспортируемой функции = HTTP-метод (GET, POST…).
// A Route Handler (route.ts) is a bare HTTP endpoint without React, like register_rest_route() in WP.
// The exported function's name is the HTTP method (GET, POST…).
export async function POST(request: NextRequest) {
  if (!process.env.REVALIDATE_SECRET) {
    return Response.json({ message: "REVALIDATE_SECRET is not set on the frontend" }, { status: 503 });
  }
  if (!secretMatches(request.headers.get("x-headless-secret"), process.env.REVALIDATE_SECRET)) {
    return Response.json({ message: "Invalid secret" }, { status: 401 });
  }

  const parsed = parseTags(await request.json().catch(() => null));
  if (!parsed.ok) return Response.json({ message: parsed.error }, { status: 400 });

  for (const tag of parsed.tags) revalidateTag(tag, { expire: 0 });
  // Контент изменился — пусть proxy заново проверит, какие пути существуют. / Content changed — proxy re-checks which paths exist.
  bumpRouteEpoch();

  return Response.json({
    revalidated: parsed.tags,
    message: parsed.tags.length ? `Tags purged: ${parsed.tags.length}` : "Connection OK",
  });
}
