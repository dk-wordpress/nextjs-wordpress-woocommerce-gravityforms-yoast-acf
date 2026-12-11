import { cacheLife, cacheTag } from "next/cache";

import { MENUS } from "@/config/menus";
import { TAG } from "@/lib/cache-tags";
import { absoluteUrl, buildLlmsTxt, menuToLinks } from "@/lib/llms-txt";
import { getMenu, getPosts, getSiteSettings } from "@/lib/wp";
import { SITE_URL } from "@/lib/wp/config";

/**
 * /llms.txt — Markdown-описание сайта для LLM (https://llmstxt.org/), собирается из данных WP.
 * Папка называется «llms.txt»: в App Router имя папки = сегмент URL, точка в нём допустима
 * (как app/robots.ts → /robots.txt, только здесь обычный Route Handler).
 *
 * Без этого файла адрес попадал в каталог `[...path]` и отдавал HTML-страницу 404, которая
 * рендерится с запросами к WP. Lighthouse ждёт файл не дольше 2 с — и ставил провал.
 *
 * /llms.txt — a Markdown description of the site for LLMs (https://llmstxt.org/), built from WP data.
 * The folder is named "llms.txt": in the App Router the folder name is the URL segment, a dot is fine
 * (like app/robots.ts → /robots.txt, but here it's a plain Route Handler).
 *
 * Without it the URL fell into the `[...path]` catch-all and returned an HTML 404 page rendered with
 * WP requests. Lighthouse waits 2 s at most for the file — and reported a failure.
 */

// 'use cache' + явный cacheLife: Next пререндерит ответ при сборке, дальше он отдаётся из кэша
// (как transient в WP), а вебхук плагина сбрасывает его по тегам при правке контента или меню.
// Явный cacheLife здесь важен: без него короткий кэш ошибки WP «протёк» бы наружу.
// 'use cache' + an explicit cacheLife: Next prerenders the response at build time, then serves it
// from the cache (like a WP transient); the plugin webhook purges it by tag when content or menus change.
// The explicit cacheLife matters: without it the short WP error cache would leak outward.
async function loadLlmsTxt(): Promise<string> {
  "use cache";
  cacheTag(TAG.wp, TAG.settings, TAG.menus, TAG.content);

  const [settings, menu, posts] = await Promise.all([getSiteSettings(), getMenu(MENUS.header), getPosts(1)]);

  // WP не ответил — файл всё равно валидный (запасные значения), но кэшируем ненадолго.
  // WP didn't respond — the file is still valid (fallback values), but cache it briefly.
  if (settings.ok && menu.ok && posts.ok) cacheLife("hours");
  else cacheLife("minutes");

  return buildLlmsTxt({
    siteUrl: SITE_URL,
    title: settings.data.title,
    description: settings.data.description,
    sections: menuToLinks(menu.data, SITE_URL),
    posts: posts.data.posts.slice(0, 10).map((p) => ({ title: p.title, url: absoluteUrl(p.href, SITE_URL) })),
  });
}

export async function GET() {
  return new Response(await loadLlmsTxt(), {
    headers: {
      // text/markdown — тип из спецификации llms.txt; браузер покажет его как текст.
      // text/markdown — the type from the llms.txt spec; browsers show it as text.
      "Content-Type": "text/markdown; charset=utf-8",
      // Служебный файл не должен попадать в поисковую выдачу. / A service file shouldn't show up in search results.
      "X-Robots-Tag": "noindex",
    },
  });
}
