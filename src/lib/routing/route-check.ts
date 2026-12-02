/**
 * Логика маршрутизации Proxy — чистая функция check(): по сегментам URL и «WP-зависимостям»
 * (передаются аргументом) решает: пропустить, 404, редирект или rewrite. Без Next и без кэшей —
 * поэтому покрыта юнит-тестами (__tests__/lib/route-check.test.ts). Сам proxy.ts — только HTTP и кэши.
 *
 * Proxy routing logic — the pure check() function: from URL segments and "WP dependencies"
 * (passed as an argument) it decides: pass, 404, redirect or rewrite. No Next and no caches —
 * so it's covered by unit tests (__tests__/lib/route-check.test.ts). proxy.ts itself is just HTTP and caches.
 */
import { TAXONOMY_ROUTE } from "@/lib/wp/config";
import type { Routing } from "@/lib/wp/routing";
import { parseDateArchive } from "@/lib/wp/date-archive";
import { samePath } from "@/lib/wp/utils";
import type {
  PathTarget,
  PostFilter,
  ReadingSettings,
  Taxonomy,
} from "@/lib/wp/types";

// Рубрики/метки: путь → { id, канонический путь } или null.
// Categories/tags: path → { id, canonical path } or null.
export type TermTarget = { id: number; path: string } | null;
/** "blog/category" → ["blog","category"]; "" (без префикса / no prefix) → []. */
export const segmentsOf = (base: string): string[] => (base ? base.split("/") : []);

/**
 * ["topics","news"] → { taxonomy: "category", rest: ["news"] } по базам из «Постоянных ссылок» или null.
 * ["topics","news"] → { taxonomy: "category", rest: ["news"] } by the Permalinks bases, or null.
 */
export function matchTaxonomy(segments: string[], routing: Routing) {
  const prefixes = [
    { taxonomy: "category" as Taxonomy, prefix: segmentsOf(routing.category) },
    { taxonomy: "post_tag" as Taxonomy, prefix: segmentsOf(routing.tag) },
  ];
  for (const { taxonomy, prefix } of prefixes) {
    if (prefix.length === 0) continue;
    if (prefix.every((part, i) => segments[i] === part)) {
      return { taxonomy, rest: segments.slice(prefix.length) };
    }
  }
  return null;
}

/** Служебные разделы фронта — их Proxy не проверяет в WP. / The frontend's own sections — the Proxy doesn't check them in WP. */
export const OWN_ROUTES = new Set(["search", "cart", "checkout"]);

/** Адреса «Моего аккаунта» (эндпоинты WooCommerce My Account). Остальное под /my-account — 404. / "My Account" URLs (WooCommerce My Account endpoints). Anything else under /my-account — 404. */
export const ACCOUNT_PATH =
  /^my-account(\/(orders|downloads|edit-account|register|lost-password|reset-password|edit-address(\/(billing|shipping))?|view-order\/[1-9]\d*))?$/;

export const PAGE_N = /^[1-9]\d*$/;

/** Итог проверки: пропустить, 404 или редирект. / Check result: pass through, 404 or redirect. */
export type Verdict =
  | { kind: "next" }
  | { kind: "404" }
  | { kind: "redirect"; to: string }
  /** Отдать другой внутренний маршрут, не меняя URL. / Serve a different internal route without changing the URL. */
  | { kind: "rewrite"; to: string };

/** Чистая логика маршрутизации — без Next, легко покрыть тестами. / Pure routing logic — no Next, easy to cover with tests. */
export async function check(
  segments: string[],
  wp: {
    reading: () => Promise<ReadingSettings>;
    /** Базы URL из WP («Постоянные ссылки»). / URL bases from WP (Permalinks). */
    routing: () => Promise<Routing>;
    resolve: (path: string) => Promise<PathTarget | null>;
    resolveTerm: (taxonomy: Taxonomy, path: string) => Promise<TermTarget>;
    resolveAuthor: (slug: string) => Promise<TermTarget>;
    postPageCount: (path: string) => Promise<number>;
    pageExists: (
      n: number,
      perPage: number,
      filter: PostFilter,
    ) => Promise<boolean>;
  },
): Promise<Verdict> {
  const [r, routing] = await Promise.all([wp.reading(), wp.routing()]);
  // Disable Blog: как и сам плагин в WP — 301 на главную вместо записей и «блоговых» архивов.
  // Disable Blog: like the plugin itself does in WP — a 301 to the homepage instead of posts and blog archives.
  const toHome: Verdict = { kind: "redirect", to: "/" };
  const blogOff = !routing.blog;

  const staticFront = r.showOnFront === "page";
  const all: PostFilter = { kind: "all" };

  // …/comment-page-N — так WP называет страницы комментариев; у нас это ?cpage=N (как и было в WP).
  // Браузер сохранит #comment-45 из исходной ссылки при редиректе.
  // …/comment-page-N — WP's comment page URLs; we use ?cpage=N. The browser keeps #comment-45 across the redirect.
  const cpage = segments.at(-1)?.match(/^comment-page-([1-9]\d*)$/);
  if (cpage && segments.length >= 2) {
    return { kind: "redirect", to: `/${segments.slice(0, -1).join("/")}?cpage=${cpage[1]}` };
  }

  // /blog/author/slug (+ /page/N) — архив автора, внутренний маршрут /author/… (как с рубриками).
  // /blog/author/slug (+ /page/N) — author archive, internal route /author/… (like categories).
  const authorPrefix = segmentsOf(routing.author);
  if (authorPrefix.every((part, i) => segments[i] === part)) {
    if (blogOff && segments.length > authorPrefix.length) return toHome;
    const rest = segments.slice(authorPrefix.length);
    const paged = rest.length === 3 && rest[1] === "page";
    if (!(rest.length === 1 || paged)) return { kind: "404" };
    const author = await wp.resolveAuthor(rest[0]);
    if (!author) return { kind: "404" };
    if (!paged) return { kind: "rewrite", to: `/author/${rest[0]}` };
    if (!PAGE_N.test(rest[2])) return { kind: "404" };
    if (rest[2] === "1") return { kind: "redirect", to: author.path };
    return (await wp.pageExists(Number(rest[2]), r.postsPerPage, { kind: "author", id: author.id }))
      ? { kind: "rewrite", to: `/author/${rest.join("/")}` }
      : { kind: "404" };
  }

  // /blog/2023/01/13 (+ /page/N) — архив по дате, внутренний маршрут /date/…
  // /blog/2023/01/13 (+ /page/N) — date archive, internal route /date/…
  const datePrefix = segmentsOf(routing.date);
  const dateRest = segments.slice(datePrefix.length);
  const parsed =
    datePrefix.every((part, i) => segments[i] === part) && /^\d{4}$/.test(dateRest[0] ?? "")
      ? parseDateArchive(dateRest)
      : null;
  // Не разобралось как дата — это может быть запись со структурой /%year%/%monthnum%/%postname%/:
  // идём дальше, к проверке записи/страницы (несуществующий адрес всё равно получит 404 там).
  // Didn't parse as a date — it may be a post with a /%year%/%monthnum%/%postname%/ structure:
  // move on to the post/page check (a non-existent URL still gets a 404 there).
  if (parsed) {
    if (blogOff) return toHome;
    const rest = dateRest;
    if (parsed.page === 1 && rest.at(-2) === "page") {
      return { kind: "redirect", to: `/${segments.slice(0, -2).join("/")}` };
    }
    // Пустой архив (нет записей за эту дату) — 404, как в WP.
    // An empty archive (no posts for this date) — 404, like in WP.
    return (await wp.pageExists(parsed.page, r.postsPerPage, { kind: "date", ...parsed.date }))
      ? { kind: "rewrite", to: `/date/${rest.join("/")}` }
      : { kind: "404" };
  }

  // /blog/category/…, /blog/tag/… (с вложенностью и /page/N)
  // /blog/category/…, /blog/tag/… (nested and with /page/N)
  const tax = matchTaxonomy(segments, routing);
  if (tax) {
    if (blogOff) return toHome;
    const { taxonomy, rest } = tax;
    // Внутренний маршрут: /blog/category/a/page/2 → /category/a/page/2.
    // Internal route: /blog/category/a/page/2 → /category/a/page/2.
    const internal = `/${[TAXONOMY_ROUTE[taxonomy], ...rest].join("/")}`;
    const paged = rest.length >= 3 && rest.at(-2) === "page";
    const termPath = (paged ? rest.slice(0, -2) : rest).join("/");
    if (!termPath) return { kind: "404" };
    const term = await wp.resolveTerm(taxonomy, termPath);
    if (!term) return { kind: "404" };
    if (!paged) {
      return samePath(term.path, `/${segments.join("/")}`)
        ? { kind: "rewrite", to: internal }
        : { kind: "redirect", to: term.path };
    }
    const raw = rest.at(-1)!;
    if (!PAGE_N.test(raw)) return { kind: "404" };
    const n = Number(raw);
    if (n === 1) return { kind: "redirect", to: term.path };
    if (
      !(await wp.pageExists(n, r.postsPerPage, { kind: taxonomy, id: term.id }))
    )
      return { kind: "404" };
    const canonical = `${term.path}/page/${n}`;
    return canonical === `/${segments.join("/")}`
      ? { kind: "rewrite", to: internal }
      : { kind: "redirect", to: canonical };
  }

  // /page/N — пагинация главной (только при «Latest posts»)
  // /page/N — home page pagination (only with "Your latest posts")
  if (segments.length === 2 && segments[0] === "page") {
    if (blogOff) return toHome;
    if (staticFront || !PAGE_N.test(segments[1])) return { kind: "404" };
    const n = Number(segments[1]);
    if (n === 1) return { kind: "redirect", to: "/" };
    return (await wp.pageExists(n, r.postsPerPage, all))
      ? { kind: "next" }
      : { kind: "404" };
  }

  // …/page/N — пагинация страницы записей
  // …/page/N — posts page pagination
  if (segments.length >= 3 && segments.at(-2) === "page") {
    const base = segments.slice(0, -2).join("/");
    const raw = segments.at(-1)!;
    const target = await wp.resolve(base);
    const isPostsPage =
      staticFront && target?.type === "page" && target.id === r.pageForPosts;
    if (!isPostsPage || !PAGE_N.test(raw)) return { kind: "404" };
    if (blogOff) return toHome;
    const n = Number(raw);
    if (n === 1) return { kind: "redirect", to: target.path };
    return (await wp.pageExists(n, r.postsPerPage, all))
      ? { kind: "next" }
      : { kind: "404" };
  }

  // Страница (с иерархией) или запись
  // A page (hierarchical) or a post
  const path = segments.join("/");
  const target = await wp.resolve(path);
  if (!target) {
    // Disable Blog убирает /wp/v2/posts — запись по пути уже не найти. Всё под префиксом записей (/blog/…),
    // что не оказалось страницей, — запись или её архив: на главную, как делает плагин.
    // Disable Blog removes /wp/v2/posts — a post can't be resolved by path anymore. Anything under the post prefix
    // (/blog/…) that isn't a page is a post or its archive: to the homepage, as the plugin does.
    const postsPrefix = segmentsOf(routing.posts);
    if (blogOff && postsPrefix.length > 0 && postsPrefix.every((part, i) => segments[i] === part)) return toHome;
    // /запись/N — страница многостраничной записи (<!--nextpage-->), как /post/2/ в WP.
    // /post/N — a page of a multi-page post (<!--nextpage-->), like /post/2/ in WP.
    // Номер больше числа страниц записи → 308 на саму запись, как redirect_canonical в WP
    // (иначе вышел бы «мягкий» дубль со статусом 200).
    // A number beyond the post's page count → 308 to the post itself, like redirect_canonical in WP
    // (otherwise we'd get a "soft" duplicate with status 200).
    const last = segments.at(-1)!;
    if (segments.length >= 2 && PAGE_N.test(last)) {
      const base = segments.slice(0, -1).join("/");
      const post = await wp.resolve(base);
      if (post?.type === "post") {
        if (blogOff) return toHome;
        if (last === "1" || !samePath(post.path, `/${base}`)) {
          return { kind: "redirect", to: last === "1" ? post.path : `${post.path}/${last}` };
        }
        return Number(last) <= (await wp.postPageCount(base)) ? { kind: "next" } : { kind: "redirect", to: post.path };
      }
    }
    return { kind: "404" };
  }
  if (staticFront && target.type === "page" && target.id === r.pageOnFront) {
    return { kind: "redirect", to: "/" };
  }
  if (blogOff && (target.type === "post" || (staticFront && target.id === r.pageForPosts))) return toHome;
  // Не канонический адрес (другой родитель, лишний сегмент) → туда, где объект живёт.
  // Non-canonical URL (different parent, extra segment) → redirect to where the object lives.
  if (!samePath(target.path, `/${path}`)) return { kind: "redirect", to: target.path };
  return { kind: "next" };
}

/**
 * Свои типы записей и таксономии: публичный адрес → что это. Порядок как в WP: архив типа (/work, /work/page/2),
 * запись (/work/brand-refresh), термин (/skill/design, /skill/design/page/2).
 *
 * Custom post types and taxonomies: a public URL → what it is. The order is WP's: type archive (/work, /work/page/2),
 * item (/work/brand-refresh), term (/skill/design, /skill/design/page/2).
 */
export type CustomMatch =
  | { kind: "archive"; type: string; page: number }
  | { kind: "item"; type: string; path: string }
  | { kind: "term"; taxonomy: string; path: string; page: number };

export function matchCustom(segments: string[], routing: Routing): CustomMatch | null {
  const starts = (prefix: string[]) => prefix.length > 0 && prefix.every((p, i) => segments[i] === p);
  for (const type of routing.types) {
    const archive = type.archive ? segmentsOf(type.archive) : [];
    if (starts(archive)) {
      const rest = segments.slice(archive.length);
      if (rest.length === 0) return { kind: "archive", type: type.name, page: 1 };
      if (rest.length === 2 && rest[0] === "page" && PAGE_N.test(rest[1])) {
        return { kind: "archive", type: type.name, page: Number(rest[1]) };
      }
    }
    const prefix = segmentsOf(type.slug);
    if (starts(prefix) && segments.length > prefix.length) {
      const rest = segments.slice(prefix.length);
      if (type.hierarchical || rest.length === 1) return { kind: "item", type: type.name, path: rest.join("/") };
    }
  }
  for (const tax of routing.taxonomies) {
    const prefix = segmentsOf(tax.slug);
    if (starts(prefix) && segments.length > prefix.length) {
      const rest = segments.slice(prefix.length);
      const paged = rest.length >= 3 && rest.at(-2) === "page" && PAGE_N.test(rest.at(-1)!);
      return {
        kind: "term",
        taxonomy: tax.name,
        path: (paged ? rest.slice(0, -2) : rest).join("/"),
        page: paged ? Number(rest.at(-1)) : 1,
      };
    }
  }
  return null;
}
