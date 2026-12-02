import { connection } from "next/server";

import { breakerState } from "@/lib/wp/http";
import { contractProblems, fetchPluginMeta } from "@/lib/wp/contract";

/**
 * GET /api/ready — readiness: готов ли фронт обслуживать покупателей. Проверяет WordPress (плагин dk-headless
 * отвечает на /meta), контракт с плагином (версия API, кэш-теги, базы URL) и состояние circuit breaker.
 * 200 — всё в порядке; 503 — что-то не так (список в problems). Для мониторинга/алертов и балансировщика.
 * Деталей WP наружу не отдаём — только факты «ок / не ок» и расхождения конфигурации.
 *
 * GET /api/ready — readiness: can the frontend serve customers. Checks WordPress (the dk-headless plugin
 * answers /meta), the contract with the plugin (API version, cache tags, URL bases) and the circuit breaker state.
 * 200 — all good; 503 — something's wrong (listed in problems). For monitoring/alerts and the load balancer.
 * No WP internals leak out — only ok / not ok and configuration mismatches.
 */
export async function GET() {
  await connection();
  const started = Date.now();
  const problems: string[] = [];
  let plugin: string | null = null;
  try {
    const meta = await fetchPluginMeta();
    plugin = meta.version;
    problems.push(...contractProblems(meta));
  } catch (err) {
    problems.push(`WordPress unreachable: ${(err as Error).message}`);
  }
  const breaker = breakerState();
  if (breaker.open) problems.push("circuit breaker open: WordPress calls are failing");
  return Response.json(
    { status: problems.length ? "degraded" : "ok", plugin, wpLatencyMs: Date.now() - started, breaker, problems },
    { status: problems.length ? 503 : 200, headers: { "Cache-Control": "no-store" } },
  );
}
