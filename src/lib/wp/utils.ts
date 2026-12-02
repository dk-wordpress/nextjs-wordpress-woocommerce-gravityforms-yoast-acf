import { POST_FORMATS } from "./types";
import type { FlatMenuItem, FormatMedia, MenuItem, PostFormat, WpImage } from "./types";

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  hellip: "…",
  ndash: "–",
  mdash: "—",
};

/**
 * REST отдаёт title.rendered уже «прогнанным» через wptexturize:
 * кавычки и тире приходят как &#8217; &#8211; и т.п.
 * GraphQL обычно отдаёт чистый текст — ещё одно отличие API.
 *
 * REST returns title.rendered already run through wptexturize:
 * quotes and dashes arrive as &#8217; &#8211; etc.
 * GraphQL usually returns plain text — yet another API difference.
 */
export function decodeEntities(input: string): string {
  return input.replace(
    /&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,
    (match, entity: string) => {
      if (entity.startsWith("#")) {
        const isHex = entity[1]?.toLowerCase() === "x";
        const code = parseInt(entity.slice(isHex ? 2 : 1), isHex ? 16 : 10);
        return Number.isNaN(code) ? match : String.fromCodePoint(code);
      }
      return NAMED_ENTITIES[entity.toLowerCase()] ?? match;
    },
  );
}

/**
 * Превращает URL из WordPress в ссылку для нашего фронта:
 *   https://demo.../index.php/about/  →  /about
 *   https://twitter.com/...           →  как есть, external: true
 *   "#" или null                      →  "#"
 *
 * Turns a WordPress URL into a link for our frontend:
 *   https://demo.../index.php/about/  →  /about
 *   https://twitter.com/...           →  as is, external: true
 *   "#" or null                       →  "#"
 */
export function toHref(
  url: string | null,
  siteUrl: string,
): { href: string; external: boolean } {
  if (!url || url.startsWith("#")) return { href: url || "#", external: false };

  let parsed: URL;
  try {
    parsed = new URL(url, siteUrl);
  } catch {
    return { href: url, external: true };
  }

  if (parsed.origin !== new URL(siteUrl).origin) {
    return { href: parsed.toString(), external: true };
  }

  // На демо-сайте «некрасивые» пермалинки: /index.php/... — убираем этот префикс.
  // The demo site has "plain" permalinks: /index.php/... — strip that prefix.
  const path =
    parsed.pathname.replace(/^\/index\.php/, "").replace(/\/+$/, "") || "/";
  return { href: path + parsed.search + parsed.hash, external: false };
}

/** Плоский список с parentId → дерево. Общая логика для REST и GraphQL. / Flat list with parentId → tree. Shared logic for REST and GraphQL. */
export function buildMenuTree(
  flat: FlatMenuItem[],
  siteUrl: string,
): MenuItem[] {
  const byId = new Map<number, MenuItem>();
  const roots: MenuItem[] = [];
  const sorted = [...flat].sort((a, b) => a.order - b.order);

  for (const item of sorted) {
    const { href, external } = toHref(item.url, siteUrl);
    byId.set(item.id, {
      id: item.id,
      label: item.label,
      href,
      external,
      target: item.target || undefined,
      children: [],
    });
  }

  for (const item of sorted) {
    const node = byId.get(item.id)!; // "!" — говорим TS: «точно не undefined, мы только что положили» / "!" tells TS: "definitely not undefined, we just put it there"
    const parent = item.parentId ? byId.get(item.parentId) : undefined;
    (parent ? parent.children : roots).push(node);
  }

  return roots;
}

/**
 * Заменяет в тексте адрес WP на адрес фронта — для canonical, og:url, JSON-LD от Yoast.
 * Ссылки на /wp-content/ (картинки, файлы) не трогаем: они физически лежат на WP.
 * (?!…) — negative lookahead: «WP_URL, за которым НЕ идёт /wp-content/».
 *
 * Replaces the WP URL with the frontend URL in text — for Yoast's canonical, og:url, JSON-LD.
 * Links to /wp-content/ (images, files) are left alone: they physically live on WP.
 * (?!…) — negative lookahead: "WP_URL NOT followed by /wp-content/".
 */
export function rewriteWpUrls(
  text: string,
  wpUrl: string,
  siteUrl: string,
): string {
  const escaped = wpUrl.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return text.replace(new RegExp(`${escaped}(?!/wp-content/)`, "g"), siteUrl);
}

/** Блоки темы, которых не должно быть в контенте на фронте (см. stripThemeOnlyBlocks).
 *  Theme blocks that must not appear in frontend content (see stripThemeOnlyBlocks). */
const THEME_ONLY_BLOCKS = [
  "wp-block-comments",
  "wp-block-post-comments-form",
  "wp-block-comments-query-loop",
  "wp-block-loginout",
  // Пагинация Query Loop: WP строит ссылки от URL текущего запроса — у нас это /wp-json/…,
  // а ?query-N-page фронт не передаёт в WP. Цикл показывает первую страницу, без ссылок «в никуда».
  // Query Loop pagination: WP builds the links from the current request URL — for us that's /wp-json/…,
  // and the frontend doesn't pass ?query-N-page to WP. The loop shows its first page, without dead links.
  "wp-block-query-pagination",
];

/**
 * Вырезает из HTML блоки темы, которые имеют смысл только на фронте WP: форму и список комментариев,
 * вход/выход. Их разметка содержит данные API-пользователя («Logged in as …», nonce выхода) —
 * мало спрятать CSS-ом, надо убрать из HTML. Плагин dk-headless и так их не рендерит; это страховка.
 * Регуляркой парный тег не найти (вложенные <div>), поэтому считаем глубину открытых/закрытых тегов.
 *
 * Cuts theme blocks that only make sense on a WP frontend out of the HTML: the comment form and list,
 * login/logout. Their markup contains the API user's data ("Logged in as …", a logout nonce) —
 * hiding with CSS isn't enough, it must leave the HTML. The dk-headless plugin doesn't render them anyway;
 * this is a safety net. A regex can't find the matching closing tag (nested <div>s), so we count tag depth.
 */
export function stripThemeOnlyBlocks(html: string): string {
  const open = new RegExp(`<([a-z][a-z0-9]*)\\b[^>]*\\bclass="[^"]*\\b(?:${THEME_ONLY_BLOCKS.join("|")})\\b[^"]*"[^>]*>`, "i");
  let out = html;
  for (let m = open.exec(out); m; m = open.exec(out)) {
    const tag = m[1].toLowerCase();
    const tagRe = new RegExp(`<(/?)${tag}\\b[^>]*>`, "gi");
    tagRe.lastIndex = m.index + m[0].length;
    let depth = 1;
    let end = out.length;
    for (let t = tagRe.exec(out); t; t = tagRe.exec(out)) {
      depth += t[1] ? -1 : 1;
      if (depth === 0) {
        end = t.index + t[0].length;
        break;
      }
    }
    out = out.slice(0, m.index) + out.slice(end);
  }
  return out;
}

/**
 * Внутренние ссылки в HTML контента → пути фронта: href="https://wp.example.com/blog/x/" → href="/blog/x".
 * Иначе клик из текста записи уводит на WP-хост (а там фронт закрыт). Файлы (/wp-content/),
 * админка и вход остаются на WP. Аналог в WP: make_link_relative(), только для домена фронта.
 *
 * Internal links in content HTML → frontend paths: href="https://wp.example.com/blog/x/" → href="/blog/x".
 * Otherwise a click inside a post leads to the WP host (whose frontend is closed). Files (/wp-content/),
 * the admin and login stay on WP. WP analogy: make_link_relative(), but for the frontend domain.
 */
export function localizeLinks(html: string, wpUrl: string): string {
  const escaped = wpUrl.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // href ссылок и action форм (блок «Поиск» шлёт на главную WP: /?s=… → наш /search).
  // Link href and form action (the Search block posts to the WP home: /?s=… → our /search).
  const re = new RegExp(`(href|action)=(["'])(${escaped}(?!/wp-(?:content|admin|login|json)|/xmlrpc)[^"']*)\\2`, "g");
  return html.replace(re, (_m, attr: string, quote: string, url: string) => `${attr}=${quote}${toHref(url.replace(/&amp;/g, "&"), wpUrl).href.replace(/&/g, "&amp;")}${quote}`);
}

/**
 * Один и тот же ли это путь: "/greek/επίπεδο-2" и "/greek/%ce%b5%cf%80…-2" — да.
 * WP отдаёт ссылки с кириллицей/греческим в percent-encoding, а Next передаёт в params уже
 * раскодированные сегменты — сравнивать «как строки» нельзя, иначе редирект сам на себя.
 *
 * Whether two paths are the same: "/greek/επίπεδο-2" and "/greek/%ce%b5%cf%80…-2" — yes.
 * WP returns non-Latin links percent-encoded, while Next passes already-decoded segments in params —
 * comparing them as plain strings would cause a redirect to itself.
 */
export function samePath(a: string, b: string): boolean {
  const norm = (p: string) => {
    try {
      return decodeURIComponent(p).replace(/\/+$/, "") || "/";
    } catch {
      return p; // битый %-код — сравниваем как есть / a broken %-escape — compare as is
    }
  };
  return norm(a) === norm(b);
}

/** decodeURIComponent без исключения на битом "%". / decodeURIComponent that doesn't throw on a broken "%". */
export function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

/**
 * "about/team" → "team": slug — последний сегмент пути, РАСКОДИРОВАННЫЙ.
 * Не-латинские slug (греческий, кириллица) приходят в URL как %ce%b5…; WPGraphQL ищет по «живому» slug
 * (επίπεδο-2) и закодированный не находит → был 404. REST потом сам кодирует его через encodeURIComponent.
 * "about/team" → "team": the slug is the last path segment, DECODED.
 * Non-Latin slugs (Greek, Cyrillic) arrive in the URL as %ce%b5…; WPGraphQL looks up the plain slug
 * (επίπεδο-2) and doesn't find the encoded one → it was a 404. REST encodes it itself via encodeURIComponent.
 */
export function lastSegment(path: string): string {
  return safeDecode(path.split("/").filter(Boolean).at(-1) ?? "");
}

/**
 * У нескольких страниц может быть один slug (about/team и company/team).
 * Выбираем ту, чей пермалинк совпадает с запрошенным путём; иначе первую —
 * Proxy потом перенаправит на её канонический адрес (как redirect_canonical в WP).
 * Generic <T extends { link: string }> — работает с любым объектом, у которого есть link.
 *
 * Several pages can share a slug (about/team and company/team).
 * We pick the one whose permalink matches the requested path; otherwise the first one —
 * the Proxy will then redirect to its canonical URL (like redirect_canonical in WP).
 * Generic <T extends { link: string }> — works with any object that has a link,
 * and the return type stays T (not a vague object) — like a typed template in PHP generics docblocks.
 */
export function pickByPath<T extends { link: string }>(
  items: T[],
  path: string,
  wpUrl: string,
): T | undefined {
  const wanted = "/" + path.split("/").filter(Boolean).join("/");
  return (
    items.find((item) => samePath(toHref(item.link, wpUrl).href, wanted)) ?? items[0]
  );
}

/**
 * Термин по пути БЕЗ базы («Постоянные ссылки»): "parent/child" ищем среди ссылок, оканчивающихся на /parent/child.
 * База (blog/category, topics…) настраивается в WP — фронту её знать не нужно, чтобы найти термин.
 *
 * A term by its path WITHOUT the base (Permalinks): we look for "parent/child" among links ending in /parent/child.
 * The base (blog/category, topics…) is set in WP — the frontend doesn't need it to find the term.
 */
export function pickTermByPath<T extends { link: string }>(items: T[], path: string, wpUrl: string): T | undefined {
  const tail = safeDecode("/" + path.split("/").filter(Boolean).join("/"));
  return items.find((item) => safeDecode(toHref(item.link, wpUrl).href.replace(/\/+$/, "")).endsWith(tail));
}

/** Убрать HTML-теги: сообщения об ошибках WP бывают вида "<strong>Error:</strong> …". / Strip HTML tags: WP error messages look like "<strong>Error:</strong> …". */
export function stripTags(html: string): string {
  return html.replace(/<[^>]*>/g, "").trim();
}

// ── Post Formats ─────────────────────────────────────────────

/** "post-format-video" / "video" / undefined → PostFormat. Неизвестное → "standard". / Unknown → "standard". */
export function toPostFormat(raw: string | null | undefined): PostFormat {
  const slug = (raw ?? "").replace(/^post-format-/, "");
  return (POST_FORMATS as readonly string[]).includes(slug) ? (slug as PostFormat) : "standard";
}

/** Значение атрибута из строки тега: attr('<img src="x">', "src") → "x". / Attribute value from a tag string: attr('<img src="x">', "src") → "x". */
function attr(tag: string, name: string): string | null {
  const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*(["'])(.*?)\\1`, "i"));
  return m ? decodeEntities(m[2]) : null;
}

/**
 * Медиа из HTML контента — как get_media_embedded_in_content() / get_post_gallery() в WP.
 * Картинки берём только из медиатеки WP (/wp-content/uploads/): их пропускает next/image.
 * Query (?w=604 от Jetpack) срезаем — remotePatterns разрешает адреса без query.
 *
 * Media from content HTML — like get_media_embedded_in_content() / get_post_gallery() in WP.
 * Images are taken only from the WP media library (/wp-content/uploads/): next/image allows those.
 * The query (?w=604 from Jetpack) is stripped — remotePatterns allows URLs without a query.
 */
export function extractFormatMedia(
  format: PostFormat,
  html: string,
  wpUrl: string,
): FormatMedia | null {
  if (format === "image" || format === "gallery") {
    const images: WpImage[] = [];
    for (const [tag] of html.matchAll(/<img\b[^>]*>/gi)) {
      const src = attr(tag, "src")?.split("?")[0];
      if (!src?.startsWith(`${wpUrl}/wp-content/uploads/`)) continue;
      const width = Number(attr(tag, "width")) || null;
      const height = Number(attr(tag, "height")) || null;
      images.push({ url: src, alt: attr(tag, "alt") ?? "", width, height });
      if (format === "image" || images.length === 4) break;
    }
    return images.length ? { kind: "images", images } : null;
  }
  if (format === "video" || format === "audio") {
    const m = html.match(/<(iframe|video|audio)\b[\s\S]*?<\/\1>/i);
    return m ? { kind: "embed", html: m[0] } : null;
  }
  return null;
}

/** Формат link: адрес первой ссылки в контенте. / Link format: the URL of the first link in the content. */
export function firstLinkUrl(html: string): string | null {
  const m = html.match(/<a\b[^>]*>/i);
  return m ? attr(m[0], "href") : null;
}

/**
 * Формат chat: «Имя: реплика» → <strong class="chat-speaker">Имя:</strong> реплика.
 * В WP так делают темы (например, Twenty Thirteen) — разметки для спикера ядро не даёт.
 *
 * Chat format: "Name: line" → <strong class="chat-speaker">Name:</strong> line.
 * In WP, themes do this (e.g. Twenty Thirteen) — core provides no speaker markup.
 */
export function markChatSpeakers(html: string): string {
  return html.replace(
    /(<p[^>]*>)\s*([^<:]{1,40}):/g,
    '$1<strong class="chat-speaker">$2:</strong>',
  );
}

/** Поля превью для PostSummary — общий код для REST и GraphQL. / Preview fields for PostSummary — shared code for REST and GraphQL. */
export function formatPreview(format: PostFormat, html: string, wpUrl: string) {
  return {
    format,
    media: extractFormatMedia(format, html, wpUrl),
    linkUrl: format === "link" ? firstLinkUrl(html) : null,
  };
}

/** Заголовок WP (уже HTML: сущности + возможные теги) → { title: текст, titleHtml: разметка }. / WP title (already HTML: entities + possible tags) → { title: text, titleHtml: markup }. */
export function toTitles(rendered: string | null | undefined) {
  const html = rendered ?? "";
  return { title: decodeEntities(stripTags(html)), titleHtml: html };
}

// ── Отрывки, <!--more-->, <!--nextpage--> ─────────────────────
// ── Excerpts, <!--more-->, <!--nextpage--> ────────────────

/** <!--more--> (часто обёрнут в <p> редактором). / (often wrapped in <p> by the editor). */
const MORE_RE = /(?:<p>\s*)?<!--more(?:\s[^>]*)?-->(?:\s*<\/p>)?/i;
/** <!--nextpage--> (тоже бывает в <p>). / (can also be in <p>). */
const NEXTPAGE_RE = /(?:<p>\s*)?<!--nextpage-->(?:\s*<\/p>)?/gi;
/** Хвост автоотрывка: " [&hellip;]" — его ставит wp_trim_excerpt (excerpt_more). / Auto-excerpt tail: " [&hellip;]" — added by wp_trim_excerpt (excerpt_more). */
const AUTO_MORE_RE = /\s*\[(?:&hellip;|…)\]/;

/**
 * Автоотрывок из контента — как wp_trim_excerpt(): первые 55 слов текста и «[…]».
 * Нужен для страниц: у них нет поля «Отрывок», а в результатах поиска WP показывает и их.
 *
 * An auto excerpt from content — like wp_trim_excerpt(): the first 55 words of text and "[…]".
 * Needed for pages: they have no Excerpt field, yet WP shows them in search results too.
 */
export function autoExcerpt(contentHtml: string, words = 55): string {
  const all = decodeEntities(stripTags(contentHtml.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")))
    .split(/\s+/)
    .filter(Boolean);
  if (all.length === 0) return "";
  const text = all.slice(0, words).join(" ").replace(/&/g, "&amp;").replace(/</g, "&lt;");
  return `<p>${text}${all.length > words ? " [&hellip;]" : ""}</p>`;
}

/**
 * Отрывок для ленты — как решает WP в archive.php:
 * тизер до <!--more--> (the_content в ленте) / ручной отрывок / автоотрывок.
 *
 * Excerpt for the feed — as WP decides in archive.php:
 * teaser up to <!--more--> (the_content in the feed) / manual excerpt / auto excerpt.
 */
export function toExcerpt(excerptHtml: string, contentHtml: string) {
  const more = contentHtml.search(MORE_RE);
  if (more > 0) {
    return { excerpt: contentHtml.slice(0, more).trim(), excerptKind: "more" as const };
  }
  if (AUTO_MORE_RE.test(excerptHtml)) {
    // «[…]» → «…» внутри последнего абзаца.
    // "[…]" → "…" inside the last paragraph.
    return { excerpt: excerptHtml.replace(AUTO_MORE_RE, "…"), excerptKind: "auto" as const };
  }
  // Короткая запись: автоотрывок = весь текст (без «[…]»). Ручной отрывок с контентом не совпадает.
  // Short post: auto excerpt = the whole text (without "[…]"). A manual excerpt doesn't match the content.
  const plain = (html: string) => decodeEntities(stripTags(html)).replace(/\s+/g, " ").trim();
  const isAuto = plain(contentHtml).startsWith(plain(excerptHtml).slice(0, 80));
  return { excerpt: excerptHtml, excerptKind: isAuto ? ("auto" as const) : ("manual" as const) };
}

/** Теги, которые в карточке выглядят нормально: текст, ссылки, списки. / Tags that look fine in a card: text, links, lists. */
const SIMPLE_TAGS = new Set(["p", "br", "a", "strong", "b", "em", "i", "span", "code", "mark", "sup", "sub", "ul", "ol", "li"]);

/**
 * Тизер до <!--more--> для карточки в ленте. В single.php тема показывает его как есть,
 * но в маленькой карточке кнопки, колонки, галереи и цветные фоны Гутенберга выглядят мусором.
 * Только текст и ссылки → HTML как есть; есть «тяжёлые» блоки → чистый текст (как the_excerpt()).
 *
 * Teaser up to <!--more--> for a feed card. In single.php the theme shows it as is,
 * but in a small card Gutenberg buttons, columns, galleries and colored backgrounds look like junk.
 * Text and links only → HTML as is; "heavy" blocks present → plain text (like the_excerpt()).
 */
export function cardTeaser(html: string): { html: string; plain: boolean } {
  const tags = [...html.matchAll(/<([a-z][a-z0-9]*)\b/gi)].map((m) => m[1].toLowerCase());
  if (tags.every((t) => SIMPLE_TAGS.has(t))) return { html, plain: false };
  // Между блоками — пробел, чтобы слова соседних абзацев/колонок не слиплись.
  // A space between blocks so words of adjacent paragraphs/columns don't stick together.
  const text = decodeEntities(stripTags(html.replace(/<\/(p|div|li|h\d|figcaption|a)>/gi, "$& ")))
    .replace(/\s+/g, " ")
    .trim();
  return { html: `<p>${text.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</p>`, plain: true };
}

/**
 * Контент записи для single: <!--more--> → якорь <span id="more-ID">
 * (на него ведёт «Продолжить чтение» из ленты), и разбивка по <!--nextpage-->.
 * Возвращает страницы — как $pages в WP (wp_link_pages).
 *
 * Post content for single: <!--more--> → a <span id="more-ID"> anchor
 * (the feed's "Continue reading" points to it), and splitting by <!--nextpage-->.
 * Returns pages — like $pages in WP (wp_link_pages).
 */
export function splitContent(html: string, postId: number): string[] {
  const withAnchor = html.replace(MORE_RE, `<span id="more-${postId}"></span>`);
  return withAnchor.split(NEXTPAGE_RE).map((page) => page.trim());
}

/**
 * Куда вести после формы: ссылку на наш WP-сайт превращаем в путь фронта, чужие — только http(s).
 * Where to go after the form: a link to our WP site becomes a frontend path; others — http(s) only.
 */
export function confirmationTarget(url: string, wpUrl: string): string | null {
  const { href, external } = toHref(url, wpUrl);
  if (!external) return href;
  try {
    return ["http:", "https:"].includes(new URL(href).protocol) ? href : null;
  } catch {
    return null;
  }
}
