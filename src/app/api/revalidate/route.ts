import { revalidateTag } from "next/cache";

import { bumpRouteEpoch } from "@/lib/cache/route-epoch";
import type { NextRequest } from "next/server";

import { expireSharedRoutes } from "@/lib/cache/shared-cache";
import { parseTags, purgeProfile, secretMatches } from "@/lib/revalidate";

/**
 * POST /api/revalidate — вебхук плагина Headless из WordPress.
 * Заголовок X-Headless-Secret, тело { tags: ["wp-content", "product-hoodie", …] }.
 *
 * Аналогия с WP: как очистка LiteSpeed Cache по save_post — только кэш живёт тут, в Next.
 * Широкие теги — revalidateTag(tag, "max") (посетитель не ждёт, свежая копия собирается в фоне),
 * точечные (товар, форма) — { expire: 0 }. Почему — см. purgeProfile() в lib/revalidate.ts.
 *
 * POST /api/revalidate — the webhook of the Headless plugin in WordPress.
 * Header X-Headless-Secret, body { tags: ["wp-content", "product-hoodie", …] }.
 *
 * WP analogy: like LiteSpeed Cache purging on save_post — except the cache lives here, in Next.
 * Broad tags — revalidateTag(tag, "max") (the visitor doesn't wait, a fresh copy builds in the background),
 * narrow ones (product, form) — { expire: 0 }. See purgeProfile() in lib/revalidate.ts for why.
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

  for (const tag of parsed.tags) revalidateTag(tag, purgeProfile(tag));
  // Контент изменился — пусть proxy заново проверит, какие пути существуют. / Content changed — proxy re-checks which paths exist.
  // bumpRouteEpoch() — кэш proxy в этом же процессе (next start, Docker). На Vercel proxy — отдельная функция,
  // до неё дотягивается только общий кэш: expireSharedRoutes().
  // bumpRouteEpoch() is the proxy cache in this same process (next start, Docker). On Vercel the proxy is a separate
  // function, only the shared cache reaches it: expireSharedRoutes().
  bumpRouteEpoch();
  await expireSharedRoutes();

  return Response.json({
    revalidated: parsed.tags,
    message: parsed.tags.length ? `Tags purged: ${parsed.tags.length}` : "Connection OK",
  });
}
