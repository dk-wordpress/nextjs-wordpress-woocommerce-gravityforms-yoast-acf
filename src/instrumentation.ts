import type { Instrumentation } from "next";


/**
 * instrumentation.ts — хук сервера Next: register() при старте, onRequestError() на каждую
 * необработанную серверную ошибку (рендер, Server Action, Route Handler, Proxy).
 * Одна точка для логов: сюда же позже подключается Sentry/OpenTelemetry.
 * Аналог в WP — обработчик set_error_handler()/WP_DEBUG_LOG, только для всего сервера сразу.
 *
 * instrumentation.ts — a Next server hook: register() on startup, onRequestError() for every
 * unhandled server error (render, Server Action, Route Handler, Proxy).
 * One place for logs: Sentry/OpenTelemetry plugs in here later.
 * The WP equivalent is set_error_handler()/WP_DEBUG_LOG, but for the whole server at once.
 */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  const error = err instanceof Error ? err : new Error(String(err));
  // digest — id ошибки, который пользователь видит в error.tsx; по нему ищем запись в логе.
  // digest — the error id the user sees in error.tsx; use it to find the log entry.
  const digest = typeof err === "object" && err && "digest" in err ? String(err.digest) : undefined;
  // Одна строка JSON — удобно для логов Vercel/Railway/Docker. / One JSON line — handy for Vercel/Railway/Docker logs.
  console.error(
    JSON.stringify({
      level: "error",
      message: error.message,
      digest,
      method: request.method,
      path: request.path,
      routePath: context.routePath,
      routeType: context.routeType,
      renderSource: context.renderSource,
    }),
  );
};

/**
 * Старт сервера: один раз сверяем контракт с плагином и пишем расхождения в лог (не блокируя запуск).
 * Только Node-рантайм: в edge нет нужных модулей. Ошибка сети тут не важна — /api/ready покажет её позже.
 *
 * Server start: check the plugin contract once and log mismatches (without blocking startup).
 * Node runtime only: edge lacks the modules. A network error doesn't matter here — /api/ready shows it later.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build") return;
  // Без TRUSTED_IP_HEADER IP берётся из X-Forwarded-For — его может подделать клиент, если перед Next нет прокси.
  // Тогда лимиты попыток входа по IP обходятся. Задайте заголовок своей платформы.
  // Without TRUSTED_IP_HEADER the IP comes from X-Forwarded-For — a client can fake it if no proxy sits in front
  // of Next, and per-IP login limits are bypassed. Set your platform's header.
  if (process.env.NODE_ENV === "production" && !process.env.TRUSTED_IP_HEADER) {
    console.warn(JSON.stringify({
      level: "warn",
      msg: "TRUSTED_IP_HEADER is not set: client IPs come from X-Forwarded-For (set cf-connecting-ip, x-vercel-forwarded-for or x-real-ip)",
    }));
  }
  void (async () => {
    try {
      const { contractProblems, fetchPluginMeta } = await import("@/lib/wp/contract");
      const problems = contractProblems(await fetchPluginMeta());
      for (const p of problems) console.warn(JSON.stringify({ level: "warn", msg: "plugin contract", problem: p }));
    } catch (err) {
      console.warn(JSON.stringify({ level: "warn", msg: "plugin contract check skipped", error: (err as Error).message }));
    }
  })();
}
