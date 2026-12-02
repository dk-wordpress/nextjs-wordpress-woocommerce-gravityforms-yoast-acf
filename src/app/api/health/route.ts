import { connection } from "next/server";

/**
 * GET /api/health — liveness: процесс Next жив. Без похода в WP — его падение не должно перезапускать фронт
 * (страницы из кэша продолжают работать). Для healthcheck Docker/Railway.
 *
 * GET /api/health — liveness: the Next process is alive. No WP call — WP being down must not restart the frontend
 * (cached pages keep working). For the Docker/Railway healthcheck.
 */
export async function GET() {
  await connection(); // ответ на каждый запрос, не из кэша / a response per request, not from cache
  return Response.json({ status: "ok", uptime: Math.round(process.uptime()) }, { headers: { "Cache-Control": "no-store" } });
}
