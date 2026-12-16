import { YoastBreadcrumbs } from "@/components/seo/yoast-breadcrumbs";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";

import { BlogSidebar } from "@/components/site/blog-sidebar";
import { CommentsSection } from "@/components/comments/comments-section";
import { PageView } from "@/components/wp/page-view";
import { PostList, pagedHref } from "@/components/wp/post-list";
import { PostView } from "@/components/wp/post-view";
import { parsePaged, parsePostPage } from "@/lib/route-params";
import { pagedTitle, toMetadata } from "@/lib/seo";
import { getPage, getPost, getPosts, getReadingSettings } from "@/lib/wp";
import { menuPagePaths, postPaths } from "@/lib/prerender";
import { samePath, splitContent } from "@/lib/wp/utils";
import { CommentsSkeleton, PageFallback } from "@/components/site/loading-fallback";

/**
 * [...path] — catch-all: ловит /about, /about/team, /hello-world, /blog-2/page/3.
 * Это наш «WP-роутер» (аналог WP::parse_request + шаблонная иерархия):
 *   • …/page/N            → пагинация страницы записей (home.php, paged)
 *   • путь страницы        → page.php (с учётом иерархии родитель/ребёнок)
 *   • иначе путь записи    → single.php
 * Страница главной → 308 на «/», страница записей → список записей.
 *
 * Коды ответа (404 / 308 на канонический адрес) для незнакомых URL ставит src/proxy.ts
 * ДО рендера; notFound()/redirect здесь — страховка, они срабатывают уже при стриминге.
 *
 * [...path] — a catch-all: matches /about, /about/team, /hello-world, /blog-2/page/3.
 * This is our "WP router" (the equivalent of WP::parse_request + the template hierarchy):
 *   • …/page/N            → posts page pagination (home.php, paged)
 *   • a page path         → page.php (respecting the parent/child hierarchy)
 *   • otherwise a post path → single.php
 * The front page → 308 to "/", the posts page → the post list.
 *
 * Response codes (404 / 308 to the canonical URL) for unknown URLs are set by src/proxy.ts
 * BEFORE rendering; notFound()/redirect here are a safeguard, they fire while streaming.
 */

type Params = PageProps<"/[...path]">["params"];
type SearchParams = PageProps<"/[...path]">["searchParams"];

/**
 * Запись по пути — сначала целиком, потом как «запись + номер страницы».
 *
 * Post by path — first as a whole, then as "post + page number".
 */
async function findPost(segments: string[], fullPromise = getPost(segments.join("/"))) {
  const full = await fullPromise;
  if (!full.ok || full.data) return { result: full, n: 1 };
  const multi = parsePostPage(segments);
  if (!multi) return { result: full, n: 1 };
  return { result: await getPost(multi.base), n: multi.n };
}

// generateStaticParams — список URL, которые Next соберёт заранее при `next build`
// (как прогреть кэш страниц). Остальные URL рендерятся по первому запросу.
// generateStaticParams — the list of URLs Next builds ahead of time during `next build`
// (like warming up a page cache). Other URLs are rendered on first request.
export async function generateStaticParams() {
  // Пререндерим страницу записей, все записи и страницы WP из меню (см. lib/prerender.ts);
  // остальное соберётся при первом заходе и попадёт в кэш (ISR).
  // Prerender the posts page, all posts and the WP pages from the menus (see lib/prerender.ts);
  // the rest is built on first visit and goes into the cache (ISR).
  const [{ data: reading }, posts, pages] = await Promise.all([
    getReadingSettings(),
    postPaths(),
    menuPagePaths(),
  ]);
  const paths = [...new Set([...posts, ...pages].map((segments) => `/${segments.join("/")}`))];
  if (reading.showOnFront === "page" && reading.pageForPosts) {
    const { data: page } = await getPage({ id: reading.pageForPosts });
    if (page) paths.unshift(page.path);
  }
  const params = paths
    .filter((p) => p !== "/")
    .map((p) => ({ path: p.split("/").filter(Boolean) }));
  return params.length ? params : [{ path: ["sample-page"] }];
}

// generateMetadata — <title>, description, canonical для URL; ≈ wp_head() + Yoast.
// generateMetadata — <title>, description, canonical for the URL; ≈ wp_head() + Yoast.
export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const segments = (await params).path;
  const paged = parsePaged(segments);
  const path = paged ? paged.base : segments.join("/");
  const [{ data: reading }, { data: page }] = await Promise.all([
    getReadingSettings(),
    getPage({ path }),
  ]);

  if (page) {
    const meta = toMetadata(page.seo, page.title, reading.blogPublic);
    // /blog-2/page/2: свой title и canonical — у каждой страницы пагинации свой адрес.
    // /blog-2/page/2: its own title and canonical — each pagination page has its own URL.
    if (paged) {
      return {
        ...meta,
        title: pagedTitle(meta.title, paged.n),
        alternates: { canonical: `${page.path}/page/${paged.n}` },
      };
    }
    return meta;
  }

  const { result, n } = await findPost(segments);
  const post = result.data;
  if (!post) return {};
  const meta = toMetadata(post.seo, post.title, reading.blogPublic);
  // /post/2: своя страница — свой canonical и title (как Yoast на paged-записях).
  // /post/2: its own page — its own canonical and title (like Yoast on paged posts).
  return n > 1
    ? { ...meta, title: pagedTitle(meta.title, n), alternates: { canonical: `${post.path}/${n}` } }
    : meta;
}

export default function CatchAllPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  // params читаем ВНУТРИ <Suspense> — так Next отдаёт общий каркас сразу,
  // а контент конкретного URL дорисовывает (дока «ISR with Cache Components»).
  // We read params INSIDE <Suspense> — so Next sends the shared shell right away
  // and streams in the content for the specific URL (see the "ISR with Cache Components" docs).
  return (
    <Suspense fallback={<PageFallback />}>
      <CatchAllContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function CatchAllContent({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  // Обсуждение — свой <Suspense>: ?cpage читается только там, остальная страница не ждёт.
  // Comments get their own <Suspense>: ?cpage is read only there, the rest of the page doesn't wait.
  const comments = (id: number, path: string) => (
    // min-h: место под блок комментариев заранее, иначе он «выталкивает» сайдбар вниз (CLS).
    // min-h: reserve room for the comments block, otherwise it pushes the sidebar down (CLS).
    // Без LoadingHold: комментарии — ниже первого экрана и всегда дорисовываются на запросе (?cpage),
    // поэтому плашка «Загрузка страницы…» не должна их ждать — сама запись уже на экране из кэша.
    // No LoadingHold: comments are below the fold and always render per request (?cpage),
    // so the "Loading page…" pill must not wait for them — the post itself is already on screen from the cache.
    <Suspense fallback={<div className="min-h-[28rem]"><CommentsSkeleton /></div>}>
      <CommentsSection postId={id} path={path} searchParams={searchParams} />
    </Suspense>
  );

  const segments = (await params).path;
  const path = segments.join("/");
  const paged = parsePaged(segments);

  // Независимые запросы — параллельно (Promise.all), а не цепочкой: настройки чтения, страница и запись
  // по этому пути. Все они кэшированы ('use cache'), так что «лишний» запрос записи для страницы бесплатен.
  // Правило ошибок: не загрузилась ОДИНОЧНАЯ страница/запись → throw (error.tsx), не список → плашка WpDataAlert.
  // Independent requests run in parallel (Promise.all), not as a chain: reading settings, the page and the post
  // at this path. They're all cached ('use cache'), so the "extra" post request for a page is free.
  // Error rule: a SINGLE page/post failed → throw (error.tsx); a list failed → the WpDataAlert banner.
  const postPromise = paged ? null : getPost(path);
  const [{ data: reading }, pageResult] = await Promise.all([
    getReadingSettings(),
    getPage({ path: paged ? paged.base : path }),
  ]);
  if (!pageResult.ok) throw new Error(pageResult.error.message);
  const staticFront = reading.showOnFront === "page";

  // ── /{страница записей}/page/N ──
  // ── /{posts page}/page/N ──
  if (paged) {
    const page = pageResult.data;
    if (!staticFront || !page || page.id !== reading.pageForPosts) notFound();
    if (paged.n === 1) permanentRedirect(page.path);
    const result = await getPosts(paged.n);
    if (result.ok && result.data.posts.length === 0) notFound();
    return (
      <PostList
        result={result}
        hrefFor={(n) => pagedHref(page.path, n)}
        search
        title={page.title}
        breadcrumbs={<YoastBreadcrumbs schema={page.seo.schema} />}
      />
    );
  }

  // ── страница ──
  // ── page ──
  const page = pageResult.data;
  if (page) {
    if (staticFront && page.id === reading.pageOnFront) permanentRedirect("/");
    // Нашли страницу с таким slug, но под другим родителем → на канонический адрес.
    // Found a page with this slug but under a different parent → redirect to the canonical URL.
    if (!samePath(page.path, `/${path}`)) permanentRedirect(page.path);
    if (staticFront && page.id === reading.pageForPosts) {
      return (
        <PostList
          result={await getPosts(1)}
          hrefFor={(n) => pagedHref(page.path, n)}
          search
          title={page.title}
          breadcrumbs={<YoastBreadcrumbs schema={page.seo.schema} />}
        />
      );
    }
    return <PageView page={page} comments={comments(page.id, page.path)} />;
  }

  // ── запись ──
  // ── post ──
  const { result: postResult, n } = await findPost(segments, postPromise ?? undefined);
  if (!postResult.ok) throw new Error(postResult.error.message);
  const post = postResult.data;
  if (!post) notFound();
  // /post/1 и несуществующая /post/99 → на саму запись (как redirect_canonical);
  // чужой родитель в пути → на канонический адрес.
  // /post/1 and a non-existent /post/99 → to the post itself (like redirect_canonical);
  // a wrong parent in the path → to the canonical URL.
  const pageCount = splitContent(post.content, post.id).length;
  const canonical = n > 1 && n <= pageCount ? `${post.path}/${n}` : post.path;
  if (!samePath(canonical, `/${path}`)) permanentRedirect(canonical);
  return (
    <PostView
      post={post}
      page={n}
      comments={comments(post.id, post.path)}
      sidebar={<BlogSidebar />}
    />
  );
}
