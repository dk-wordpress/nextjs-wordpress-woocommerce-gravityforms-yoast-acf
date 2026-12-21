import { NextResponse, type NextRequest } from "next/server";

import { TtlCache, type CacheStatus } from "@/lib/cache/ttl-cache";
import { TAXONOMY_ROUTE } from "@/lib/wp/config";
import { splitContent } from "@/lib/wp/utils";
import { getRawSource } from "@/lib/wp/source";
import { productExists } from "@/lib/woo/store-api";
import { isFilteredShopQuery } from "@/lib/woo/filters";
import { matchRedirect, type RedirectRule } from "@/lib/routing/redirects";
import { fetchContentItem, fetchContentList, fetchCustomTerm } from "@/lib/wp/rest";
import { DEFAULT_ROUTING, fetchRedirects, fetchRouting, type Routing } from "@/lib/wp/routing";
import type {
  PathTarget,
  PostFilter,
  ReadingSettings,
  Taxonomy,
} from "@/lib/wp/types";
import { routeEpoch } from "@/lib/cache/route-epoch";
import { existsTtl, sharedLoader } from "@/lib/cache/shared-cache";
import { ACCOUNT_PATH, OWN_ROUTES, PAGE_N, check, matchCustom, matchTaxonomy, segmentsOf, type TermTarget, type Verdict } from "@/lib/routing/route-check";

/**
 * Proxy (в Next ≤15 — middleware) выполняется ДО рендера страницы.
 *
 * Зачем он здесь. С Cache Components Next сразу отправляет статический «каркас»
 * страницы, а значит и статус 200. notFound()/redirect() внутри страницы
 * срабатывают уже во время стриминга: показывают 404-экран и ставят noindex,
 * но код ответа поменять поздно («мягкий 404»). Настоящие 404 и 308 для
 * незнакомых URL дока Next советует отдавать отсюда — до начала ответа.
 * Аналог в WP — template_redirect / redirect_canonical.
 *
 * Проверки тут лёгкие («существует ли», без контента) и закэшированы:
 * 'use cache' в Proxy не работает, поэтому свой TtlCache (см. lib/cache/ttl-cache.ts).
 *
 * Proxy (middleware in Next ≤15) runs BEFORE the page renders.
 *
 * Why it's here. With Cache Components Next immediately sends the static page "shell",
 * and with it a 200 status. notFound()/redirect() inside the page fire
 * during streaming: they show the 404 screen and set noindex,
 * but it's too late to change the status code (a "soft 404"). The Next docs recommend
 * returning real 404s and 308s for unknown URLs from here — before the response starts.
 * The WP equivalent is template_redirect / redirect_canonical.
 *
 * The checks here are light ("does it exist", no content) and cached:
 * 'use cache' doesn't work in the Proxy, hence our own TtlCache (see lib/cache/ttl-cache.ts).
 */

// ── Кэши ─────────────────────────────────────────────────────
// ── Caches ─────────────────────────────────────────────────
// Настройки чтения меняются редко: минута свежести + 10 минут «можно устаревшее».
// Reading settings rarely change: 1 minute fresh + 10 minutes "stale is OK".
const readingCache = new TtlCache<ReadingSettings>({
  ttlMs: 60_000,
  staleMs: 600_000,
});

// Пути: найденное — 5 минут, «не найдено» — 30 секунд (новая запись быстро станет доступна).
// Paths: found — 5 minutes, "not found" — 30 seconds (a new post becomes reachable quickly).
const pathCache = new TtlCache<PathTarget | null>({
  ttlMs: 300_000,
  staleMs: 3_600_000,
  maxEntries: 2_000,
  ttlFor: (target) => (target ? 300_000 : 30_000),
});

const pagedCache = new TtlCache<boolean>({
  ttlMs: 60_000,
  staleMs: 600_000,
  maxEntries: 500,
});

// Число страниц многостраничной записи — меняется только при правке контента.
// The page count of a multi-page post — changes only when the content is edited.
const pageCountCache = new TtlCache<number>({ ttlMs: 300_000, staleMs: 3_600_000, maxEntries: 500 });

// Авторы: slug → { id, путь } или null. Как termCache. / Authors: slug → { id, path } or null. Like termCache.
const authorCache = new TtlCache<TermTarget>({
  ttlMs: 300_000,
  staleMs: 3_600_000,
  maxEntries: 500,
  ttlFor: (t) => (t ? 300_000 : 30_000),
});

const termCache = new TtlCache<TermTarget>({
  ttlMs: 300_000,
  staleMs: 3_600_000,
  maxEntries: 1_000,
  ttlFor: (t) => (t ? 300_000 : 30_000),
});

// Товары WooCommerce: slug → есть ли (Store API). Как pathCache: «нет» помним 30 секунд.
// WooCommerce products: slug → exists? (Store API). Like pathCache: "no" is remembered for 30 seconds.
const productCache = new TtlCache<boolean>({
  ttlMs: 300_000,
  staleMs: 3_600_000,
  maxEntries: 1_000,
  ttlFor: (exists) => (exists ? 300_000 : 30_000),
});

const source = () => getRawSource();

// ── Разбор URL ───────────────────────────────────────────────
// ── URL parsing ───────────────────────────────────────────────
/** Худший статус кэша по всем проверкам запроса — для заголовка X-Route-Cache. / Worst cache status across the request's checks — for the X-Route-Cache header. */
const statusRank: Record<CacheStatus, number> = { HIT: 0, STALE: 1, MISS: 2 };

// Базы URL («Постоянные ссылки») — меняются редко; сбрасываются вебхуком через эпоху.
// URL bases (Permalinks) — rarely change; dropped by the webhook via the epoch.
const routingCache = new TtlCache<Routing>({ ttlMs: 60_000, staleMs: 600_000 });
// Правила Redirection: минута свежести; правка правила в WP сбрасывает их вебхуком (эпоха).
// Redirection rules: fresh for a minute; editing a rule in WP drops them via the webhook (epoch).
const redirectsCache = new TtlCache<RedirectRule[]>({ ttlMs: 60_000, staleMs: 600_000 });

// Существование записей/терминов своих типов. / Existence of custom type items/terms.
const customCache = new TtlCache<boolean>({ ttlMs: 300_000, staleMs: 3_600_000, maxEntries: 1_000, ttlFor: (v) => (v ? 300_000 : 30_000) });

const ALL_CACHES = [customCache, redirectsCache, routingCache, readingCache, pathCache, pagedCache, pageCountCache, authorCache, termCache, productCache];
let seenEpoch = routeEpoch();

const PROXY_DEADLINE_MS = 2_000;
// Общие для всех запросов данные (правила редиректов, базы URL) — не ждём дольше секунды.
// Data shared by all requests (redirect rules, URL bases) — don't wait longer than a second.
const PREFETCH_DEADLINE_MS = 1_000;

/** Товар → внутренний маршрут /product/[slug] (rewrite, если база в «Постоянных ссылках» другая). / Product → internal /product/[slug] route. */
function internalProduct(slug: string, request: NextRequest, pathname: string) {
  const internal = new URL(`/product/${slug}${request.nextUrl.search}`, request.url);
  return internal.pathname === pathname ? NextResponse.next() : NextResponse.rewrite(internal);
}

/** Промис или ошибка по истечении ms. / A promise or an error once ms elapse. */
function withDeadline<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`WP check exceeded ${ms} ms`)), ms);
  });
  return Promise.race([promise, deadline]).finally(() => clearTimeout(timer));
}

export async function proxy(request: NextRequest) {
  // Вебхук ревалидации сменил эпоху → наши кэши путей устарели. / The revalidation webhook bumped the epoch → our path caches are stale.
  if (seenEpoch !== routeEpoch()) {
    seenEpoch = routeEpoch();
    for (const cache of ALL_CACHES) cache.invalidate();
  }
  const { pathname, searchParams } = request.nextUrl;
  const segments = pathname.split("/").filter(Boolean);

  // Правила Redirection и базы URL нужны почти каждому запросу — грузим ПАРАЛЛЕЛЬНО и не дольше
  // PREFETCH_DEADLINE_MS. На холодном старте (кэш в памяти пуст) раньше это были два последовательных
  // похода в WP по 8 с таймаута каждый — именно их ждал посетитель после простоя сайта.
  // Не успели — идём дальше без правил и с базами по умолчанию (fail open), а загрузка продолжается
  // в фоне и заполнит кэш для следующих запросов (single-flight в TtlCache).
  // Redirection rules and URL bases are needed by almost every request — load them IN PARALLEL and for at most
  // PREFETCH_DEADLINE_MS. On a cold start (empty in-memory cache) these used to be two sequential
  // WP calls with an 8 s timeout each — exactly what a visitor waited for after the site sat idle.
  // If they're late we go on without rules and with default bases (fail open), while the load continues
  // in the background and fills the cache for later requests (single-flight in TtlCache).
  const [rules, routing] = await Promise.all([
    withDeadline(redirectsCache.get("rules", sharedLoader("rules", fetchRedirects)), PREFETCH_DEADLINE_MS)
      .then((r) => r.value)
      .catch(() => [] as RedirectRule[]),
    withDeadline(routingCache.get("routing", sharedLoader("routing", fetchRouting)), PREFETCH_DEADLINE_MS)
      .then((r) => r.value)
      .catch(() => DEFAULT_ROUTING),
  ]);

  // Плагин Redirection — первым, как в WP (он срабатывает раньше шаблонов). WP недоступен — правила пропускаем.
  // The Redirection plugin goes first, as in WP (it fires before templates). WP down — skip the rules.
  const hit = matchRedirect(pathname + request.nextUrl.search, rules);
  if (hit) {
    if (!hit.target) {
      // «Ошибка» 404/410: показываем нашу 404-страницу с нужным статусом. / "Error" 404/410: our 404 page with that status.
      return NextResponse.rewrite(new URL("/_not-found", request.url), { status: hit.code });
    }
    return NextResponse.redirect(new URL(hit.target, request.url), hit.code);
  }

  // WP-ссылки на поиск (/?s=…) → наш /search?s=…
  // WP search links (/?s=…) → our /search?s=…
  if (segments.length === 0) {
    const s = searchParams.get("s");
    return s === null
      ? NextResponse.next()
      : NextResponse.redirect(
          new URL(`/search?s=${encodeURIComponent(s)}`, request.url),
          308,
        );
  }
  if (OWN_ROUTES.has(segments[0])) return NextResponse.next();
  if (segments[0] === "my-account") {
    return ACCOUNT_PATH.test(segments.join("/"))
      ? NextResponse.next()
      : NextResponse.rewrite(new URL("/_not-found", request.url), { status: 404 });
  }

  // /shop — каталог WooCommerce (свой маршрут app/shop). Проверяем только форму URL:
  // /shop — the WooCommerce catalog (our own app/shop route). We only check the URL shape:
  // /shop, /shop/page/N; /shop/page/1 → /shop; всё остальное под /shop — 404.
  // /shop, /shop/page/N; /shop/page/1 → /shop; anything else under /shop — 404.
  // Есть ли N-я страница, зависит от фильтров в query — это решает сама страница.
  // Whether page N exists depends on the query filters — the page itself decides that.
  // С фильтрами (?filter_color=…, ?orderby=price) — rewrite на динамический /shop/filtered/N,
  // без фильтров — на статичный /shop/catalog/N (кэш CDN). Оба внутренних адреса снаружи — 404.
  // Rewrite нужен и «голому» каталогу: если URL совпадает с маршрутом, клиентский роутер запоминает
  // /shop и потом показывает его же для /shop?filter_…, не спрашивая сервер (см. shop/catalog/[n]/page.tsx).
  // With filters (?filter_color=…, ?orderby=price) — rewrite to the dynamic /shop/filtered/N,
  // without them — to the static /shop/catalog/N (CDN cache). Both internal URLs are a 404 from outside.
  // The bare catalog needs a rewrite too: if the URL matches the route, the client router remembers
  // /shop and later shows it for /shop?filter_… without asking the server (see shop/catalog/[n]/page.tsx).
  if (segments[0] === "shop") {
    const n = segments.length === 1 ? "1" : segments.length === 3 && segments[1] === "page" && PAGE_N.test(segments[2]) ? segments[2] : null;
    if (n === null) return NextResponse.rewrite(new URL("/_not-found", request.url), { status: 404 });
    if (segments.length === 3 && n === "1") {
      return NextResponse.redirect(new URL(`/shop${request.nextUrl.search}`, request.url), 308);
    }
    return isFilteredShopQuery(searchParams)
      ? NextResponse.rewrite(new URL(`/shop/filtered/${n}${request.nextUrl.search}`, request.url))
      : NextResponse.rewrite(new URL(`/shop/catalog/${n}${request.nextUrl.search}`, request.url));
  }
  let cacheStatus: CacheStatus = "HIT";

  // /product/slug — товар WooCommerce (свой маршрут app/(shop)/product/[slug]).
  // /product/slug — a WooCommerce product (our own app/(shop)/product/[slug] route).
  // Проверяем существование до рендера → честный 404 вместо «мягкого».
  // We check existence before rendering → a real 404 instead of a "soft" one.
  // База товара из WooCommerce → «Постоянные ссылки» («product», «item», «shop/item»). Внутренний маршрут всегда
  // /product/[slug]: при другой базе — rewrite (адрес в браузере не меняется). База с %product_cat% не поддерживается.
  // The product base from WooCommerce → Permalinks ("product", "item", "shop/item"). The internal route is always
  // /product/[slug]: with another base we rewrite (the browser URL stays). A base with %product_cat% isn't supported.
  const productBase = segmentsOf(routing.product.includes("%") ? "product" : routing.product);
  if (productBase.length > 0 && productBase.every((part, i) => segments[i] === part)) {
    if (segments.length !== productBase.length + 1) return NextResponse.rewrite(new URL("/_not-found", request.url), { status: 404 });
    const slug = segments.at(-1)!;
    try {
      const { value, status } = await withDeadline(productCache.get(slug, sharedLoader(`product:${slug}`, () => productExists(slug), existsTtl)), PROXY_DEADLINE_MS);
      const response = !value
        ? NextResponse.rewrite(new URL("/_not-found", request.url), { status: 404 })
        : internalProduct(slug, request, pathname);
      response.headers.set("X-Route-Cache", status);
      return response;
    } catch {
      // Store API не ответил вовремя — пропускаем к странице (она сама сделает notFound()).
      // The Store API didn't answer in time — pass through to the page (it calls notFound() itself).
      return internalProduct(slug, request, pathname);
    }
  }

  // Внутренние маршруты CPT напрямую не открываются — только через публичные адреса.
  // CPT internal routes can't be opened directly — only via public URLs.
  if (segments[0] === "cpt" || segments[0] === "cpt-tax") {
    return NextResponse.rewrite(new URL("/_not-found", request.url), { status: 404 });
  }

  // Свои типы записей и таксономии (CPT UI, register_post_type): /work/x, /work, /skill/design.
  // Custom post types and taxonomies (CPT UI, register_post_type): /work/x, /work, /skill/design.
  const custom = matchCustom(segments, routing);
  if (custom) {
    const notFound = () => NextResponse.rewrite(new URL("/_not-found", request.url), { status: 404 });
    try {
      if (custom.kind === "archive") {
        const type = routing.types.find((t) => t.name === custom.type)!;
        // /work/page/1 → /work (канонический адрес, как redirect_canonical). / /work/page/1 → /work (canonical).
        if (custom.page === 1 && segments.at(-2) === "page") {
          return NextResponse.redirect(new URL(`/${type.archive}`, request.url), 308);
        }
        if (custom.page > 1) {
          // Страница за пределами архива — честный 404, а не пустая страница с 200. / A page past the end → a real 404.
          const { value: reading } = await readingCache.get("reading", sharedLoader("reading:reading", () => source().getReadingSettings()));
          const { value } = await customCache.get(`archive:${type.restBase}:${custom.page}`, sharedLoader(
            `archive:${type.restBase}:${custom.page}:${reading.postsPerPage}`,
            async () => (await fetchContentList(type.restBase, custom.page, reading.postsPerPage)).posts.length > 0,
            existsTtl,
          ));
          if (!value) return notFound();
        }
        return NextResponse.rewrite(new URL(`/cpt/${custom.type}/archive/${custom.page}`, request.url));
      }
      if (custom.kind === "item") {
        const type = routing.types.find((t) => t.name === custom.type)!;
        const { value } = await customCache.get(`item:${type.restBase}:${custom.path}`, sharedLoader(
          `item:${type.restBase}:${custom.path}`,
          async () => Boolean(await fetchContentItem(type.restBase, custom.path)),
          existsTtl,
        ));
        return value ? NextResponse.rewrite(new URL(`/cpt/${custom.type}/item/${custom.path}`, request.url)) : notFound();
      }
      const tax = routing.taxonomies.find((t) => t.name === custom.taxonomy)!;
      const { value } = await customCache.get(`term:${tax.restBase}:${custom.path}`, sharedLoader(
        `term:${tax.restBase}:${custom.path}`,
        async () => Boolean(await fetchCustomTerm(tax.restBase, custom.path)),
        existsTtl,
      ));
      return value
        ? NextResponse.rewrite(new URL(`/cpt-tax/${custom.taxonomy}/${custom.path}/page/${custom.page}`, request.url))
        : notFound();
    } catch {
      return NextResponse.next(); // WP не ответил — пусть страница покажет ошибку / WP didn't answer — let the page show the error
    }
  }

  // Обёртка: достаёт значение из кэша и запоминает «худший» статус.
  // Wrapper: gets the value from the cache and remembers the "worst" status.
  const cached = async <V>(
    cache: TtlCache<V>,
    key: string,
    loader: () => Promise<V>,
    ns: string,
  ) => {
    const { value, status } = await cache.get(key, sharedLoader(`${ns}:${key}`, loader, existsTtl));
    if (statusRank[status] > statusRank[cacheStatus]) cacheStatus = status;
    return value;
  };

  const reading = () =>
    cached(readingCache, "reading", () => source().getReadingSettings(), "reading");
  const resolve = (path: string) =>
    cached(pathCache, path, () => source().resolvePath(path), "path");
  const pageExists = (n: number, perPage: number, filter: PostFilter) =>
    cached(pagedCache, `${n}:${perPage}:${JSON.stringify(filter)}`, () =>
      source().postsPageExists(n, perPage, filter),
    "paged");
  const resolveTerm = (taxonomy: Taxonomy, path: string) =>
    cached(termCache, `${taxonomy}:${path}`, async () => {
      const term = await source().getTerm(taxonomy, path);
      return term ? { id: term.id, path: term.path } : null;
    }, "term");

  const resolveAuthor = (slug: string) =>
    cached(authorCache, slug, async () => {
      const author = await source().getAuthor(slug);
      return author ? { id: author.id, path: author.path } : null;
    }, "author");

  // Сколько страниц (<!--nextpage-->) у записи. Защищённая паролем — одна (контент скрыт).
  // How many pages (<!--nextpage-->) a post has. A password-protected one has one (content is hidden).
  const postPageCount = (path: string) =>
    cached(pageCountCache, path, async () => {
      const post = await source().getPost(path);
      return post && !post.protected ? splitContent(post.content, post.id).length : 1;
    }, "pages");

  let verdict: Verdict = { kind: "next" };

  try {
    // Proxy стоит перед КАЖДЫМ запросом — ждать WP дольше 2 с нельзя: тогда пропускаем проверку
    // (fail open) и отдаём страницу — она покажет данные из кэша или свой экран ошибки.
    // The proxy sits in front of EVERY request — it can't wait for WP longer than 2 s: then we skip the check
    // (fail open) and serve the page — it shows cached data or its own error screen.
    verdict = await withDeadline(
      check(segments, {
        reading,
        routing: async () => routing,
        resolve,
        resolveTerm,
        resolveAuthor,
        postPageCount,
        pageExists,
      }),
      PROXY_DEADLINE_MS,
    );
  } catch (err) {
    // Архив таксономии всё равно отдаём своему маршруту — пусть он покажет ошибку загрузки.
    // Still hand the taxonomy archive to its route — let it show the loading error.
    const tax = matchTaxonomy(segments, routing);
    if (tax) {
      verdict = {
        kind: "rewrite",
        to: `/${[TAXONOMY_ROUTE[tax.taxonomy], ...tax.rest].join("/")}`,
      };
    }
    // WP не ответил и в кэше ничего нет — не выдаём ложный 404:
    // WP didn't respond and the cache is empty — don't return a false 404:
    // пусть страница отрендерится и покажет свой экран ошибки с кнопкой «Обновить».
    // let the page render and show its own error screen with a "Retry" button.
    console.warn(
      `[proxy] check for ${pathname} skipped:`,
      (err as Error).message,
    );
  }

  const response =
    verdict.kind === "404"
      ? // Rewrite на служебный путь: Next отрисует наш 404-экран со статусом 404, / Rewrite to an internal path: Next renders our 404 screen with a 404 status,
        // URL в адресной строке не меняется.
        // the URL in the address bar doesn't change.
        NextResponse.rewrite(new URL("/_not-found", request.url), {
          status: 404,
        })
      : verdict.kind === "rewrite"
        ? NextResponse.rewrite(
            new URL(verdict.to + request.nextUrl.search, request.url),
          )
        : verdict.kind === "redirect"
          ? // 308 — постоянный редирект (как 301, но сохраняет метод запроса). / 308 — permanent redirect (like 301, but keeps the request method).
            NextResponse.redirect(new URL(verdict.to, request.url), 308)
          : NextResponse.next();

  // Видно в DevTools → Network: HIT / STALE / MISS.
  // Visible in DevTools → Network: HIT / STALE / MISS.
  response.headers.set("X-Route-Cache", cacheStatus);
  return response;
}

export const config = {
  // Только «контентные» URL: без /_next, /api и файлов с точкой (favicon.ico, картинки).
  // Only "content" URLs: no /_next, /api or files with a dot (favicon.ico, images).
  // "/" — только ради редиректа WP-поиска /?s=… → /search.
  // "/" — only for the WP search redirect /?s=… → /search.
  matcher: ["/", "/((?!_next/|api/|.*\\..*).+)"],
};
