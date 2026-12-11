import type { MenuItem } from "@/lib/wp/types";

/**
 * Сборка /llms.txt — Markdown-«визитка» сайта для LLM и ИИ-агентов (https://llmstxt.org/).
 * Чистые функции без fetch: данные из WP передаёт маршрут `app/llms.txt/route.ts`, а тесты — фикстуры.
 *
 * Lighthouse (аудит «llms.txt follows recommendations») требует: заголовок H1 (`# Название`),
 * хотя бы одну Markdown-ссылку `[текст](url)` и длину от 50 символов. Ответ-HTML (страница 404)
 * или ответ дольше 2 с — провал, поэтому файл отдаётся из кэша, а не рендерится на каждый запрос.
 *
 * Builds /llms.txt — a Markdown "business card" of the site for LLMs and AI agents (https://llmstxt.org/).
 * Pure functions, no fetch: the `app/llms.txt/route.ts` route passes WP data in, tests pass fixtures.
 *
 * Lighthouse ("llms.txt follows recommendations") requires an H1 (`# Title`), at least one Markdown
 * link `[text](url)` and 50+ characters. An HTML response (a 404 page) or one slower than 2 s fails,
 * so the file is served from the cache rather than rendered on every request.
 */

export interface LlmsLink {
  title: string;
  url: string;
  /** Необязательное пояснение после двоеточия. / Optional note after a colon. */
  note?: string;
}

export interface LlmsTxtInput {
  /** Адрес фронта без слэша в конце. / Frontend URL without a trailing slash. */
  siteUrl: string;
  /** «Название сайта» из WP; пусто — берём домен. / WP "Site Title"; empty — use the domain. */
  title: string;
  /** «Краткое описание» из WP. / WP "Tagline". */
  description: string;
  /** Разделы сайта (меню шапки). / Site sections (header menu). */
  sections: LlmsLink[];
  /** Свежие записи блога. / Recent blog posts. */
  posts: LlmsLink[];
}

/** Одна строка без переносов и лишних пробелов — Markdown-разметка в llms.txt построчная. / A single line without line breaks — llms.txt markup is line-based. */
function oneLine(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** Текст ссылки: квадратные скобки сломали бы `[текст](url)`. / Link text: square brackets would break `[text](url)`. */
function linkText(text: string): string {
  return oneLine(text).replace(/[[\]]/g, "");
}

/** Пробелы и скобки в адресе ломают `(url)` — кодируем их. / Spaces and parentheses in a URL break `(url)` — encode them. */
function linkUrl(url: string): string {
  return url.replace(/\s/g, "%20").replace(/\(/g, "%28").replace(/\)/g, "%29");
}

/** Путь фронта ("/about") → абсолютный адрес; внешние ссылки — как есть. / A frontend path ("/about") → absolute URL; external links as is. */
export function absoluteUrl(href: string, siteUrl: string): string {
  try {
    return new URL(href, `${siteUrl}/`).toString();
  } catch {
    return href;
  }
}

/**
 * Дерево меню → плоский список ссылок (вложенные пункты тоже), без «#» и повторов.
 *
 * A menu tree → a flat list of links (nested items too), without "#" and duplicates.
 */
export function menuToLinks(items: MenuItem[], siteUrl: string): LlmsLink[] {
  const seen = new Set<string>();
  const out: LlmsLink[] = [];
  const walk = (list: MenuItem[]) => {
    for (const item of list) {
      if (item.href && !item.href.startsWith("#") && item.label.trim()) {
        const url = absoluteUrl(item.href, siteUrl);
        if (!seen.has(url)) {
          seen.add(url);
          out.push({ title: item.label, url });
        }
      }
      walk(item.children);
    }
  };
  walk(items);
  return out;
}

function renderList(links: LlmsLink[]): string[] {
  return links
    .filter((l) => linkText(l.title) && l.url)
    .map((l) => {
      const note = l.note ? oneLine(l.note) : "";
      return `- [${linkText(l.title)}](${linkUrl(l.url)})${note ? `: ${note}` : ""}`;
    });
}

/**
 * Собирает llms.txt по спецификации: H1 → цитата-описание → разделы H2 со списками ссылок.
 * Раздел «Optional» по спецификации — то, что агент может пропустить при нехватке контекста.
 *
 * Builds llms.txt per the spec: H1 → blockquote summary → H2 sections with link lists.
 * Per the spec, the "Optional" section holds what an agent may skip when short on context.
 */
export function buildLlmsTxt(input: LlmsTxtInput): string {
  const siteUrl = input.siteUrl.replace(/\/+$/, "");
  const title = oneLine(input.title) || new URL(siteUrl).host;
  const description = oneLine(input.description);

  const lines: string[] = [`# ${title}`, ""];
  if (description) lines.push(`> ${description}`, "");

  // Разделы: меню шапки, а без него — главная и магазин, чтобы в файле всегда была ссылка.
  // Sections: the header menu; without it — home and shop, so the file always has a link.
  const sections = input.sections.length
    ? input.sections
    : [
        { title: "Home", url: `${siteUrl}/` },
        { title: "Shop", url: `${siteUrl}/shop` },
      ];
  lines.push("## Sections", "", ...renderList(sections), "");

  const posts = renderList(input.posts);
  if (posts.length) lines.push("## Recent posts", "", ...posts, "");

  lines.push(
    "## Optional",
    "",
    ...renderList([{ title: "Sitemap", url: `${siteUrl}/sitemap_index.xml`, note: "all public pages, posts and products" }]),
    "",
  );

  return lines.join("\n");
}
