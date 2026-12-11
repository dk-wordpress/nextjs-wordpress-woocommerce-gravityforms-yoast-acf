/**
 * /.well-known/* — служебные адреса (RFC 8615): ARD-манифест для ИИ-агентов (`ard.json`,
 * устаревший `ai-catalog.json`), security.txt, apple-app-site-association и т. п.
 *
 * У сайта таких файлов нет. Раньше эти адреса попадали в каталог `[...path]` и рендерили
 * HTML-страницу 404 с запросами к WP — медленно. Lighthouse (аудит «ARD manifest is valid»)
 * ждёт ответ не дольше 2 с: быстрый 404 он считает «неприменимо», а таймаут — провалом.
 * Здесь — мгновенный текстовый 404 без обращения к WP.
 *
 * Понадобится настоящий файл (например, security.txt) — положите его в `public/.well-known/`:
 * файлы из public отдаются раньше этого маршрута.
 *
 * /.well-known/* — service URLs (RFC 8615): the ARD manifest for AI agents (`ard.json`, legacy
 * `ai-catalog.json`), security.txt, apple-app-site-association, etc.
 *
 * The site has none of these. These URLs used to fall into the `[...path]` catch-all and render an
 * HTML 404 page with WP requests — slow. Lighthouse ("ARD manifest is valid") waits 2 s at most:
 * a fast 404 counts as "not applicable", a timeout as a failure. Here — an instant plain-text 404
 * without touching WP.
 *
 * Need a real file (e.g. security.txt)? Put it in `public/.well-known/`: files in public are served
 * before this route.
 */
export function GET() {
  return new Response("Not found", {
    status: 404,
    headers: { "Content-Type": "text/plain; charset=utf-8", "X-Robots-Tag": "noindex" },
  });
}
