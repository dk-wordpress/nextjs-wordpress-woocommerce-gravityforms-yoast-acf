import { type NextRequest } from "next/server";

import { getPosts, getRouting } from "@/lib/wp";
import { segmentsOf } from "@/lib/routing/route-check";

/**
 * GET /api/search-suggest?q=… — подсказки для поиска в шапке: до 6 результатов того же поиска, что и на /search
 * (через Relevanssi, если он стоит), из того же кэша. Тип (запись/страница/товар) определяем по адресу.
 *
 * GET /api/search-suggest?q=… — suggestions for the header search: up to 6 results of the same search as /search
 * (through Relevanssi when installed), from the same cache. The type (post/page/product) comes from the URL.
 */
export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 100);
  if (q.length < 2) return Response.json({ items: [] });

  const [result, routing] = await Promise.all([getPosts(1, { kind: "search", query: q }), getRouting()]);
  const product = `/${segmentsOf(routing.product).join("/")}/`;
  const posts = routing.posts ? `/${routing.posts}/` : null;
  const items = (result.ok ? result.data.posts : []).slice(0, 6).map((p) => ({
    id: p.id,
    title: p.title,
    href: p.href,
    image: p.image?.url ?? null,
    type: p.href.startsWith(product) ? "Product" : posts && p.href.startsWith(posts) ? "Post" : "Page",
  }));
  return Response.json(
    { items, total: result.ok ? result.data.totalPages : 0 },
    // Браузер держит ответ минуту: повторный ввод того же запроса — мгновенно. / The browser keeps it for a minute.
    { headers: { "Cache-Control": "private, max-age=60" } },
  );
}
