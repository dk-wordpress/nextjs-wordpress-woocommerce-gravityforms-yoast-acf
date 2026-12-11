import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { JsonLd } from "@/components/seo/json-ld";
import { YoastBreadcrumbs } from "@/components/seo/yoast-breadcrumbs";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getDateFormatter, type TermLink, type WpPost } from "@/lib/wp";
import { markChatSpeakers, splitContent } from "@/lib/wp/utils";

import { FormatBadge } from "./post-format";
import { WpTitle } from "./wp-content";
import { ProtectedContent } from "./protected-content";
import { WpRichContent } from "./wp-rich-content";
import { WpImage } from "./wp-image";
import { FlexibleSections } from "@/components/flexible/flexible-sections";

/**
 * Одиночная запись — аналог single.php: заголовок, дата, миниатюра, the_content().
 *
 * Single post — the equivalent of single.php: title, date, featured image, the_content().
 */
export async function PostView({
  post,
  comments,
  sidebar,
  page = 1,
}: {
  post: WpPost;
  /** Номер страницы многостраничной записи (<!--nextpage-->), с 1. / Page number of a multi-page post (<!--nextpage-->), starting at 1. */
  page?: number;
  /** Слот под обсуждение — отдельный <Suspense>-блок со своими данными. / Slot for comments — a separate <Suspense> block with its own data. */
  comments?: ReactNode;
  /** Слот сайдбара (get_sidebar()). / Sidebar slot (get_sidebar()). */
  sidebar?: ReactNode;
}) {
  // Формат даты/времени, часовой пояс и язык — из «Настройки → Общие» WP. / From WP Settings → General.
  const dates = await getDateFormatter();
  // Страницы записи (как $pages в WP) + якорь вместо <!--more-->.
  // Post pages (like $pages in WP) + an anchor instead of <!--more-->.
  const pages = splitContent(post.content, post.id);
  const content = pages[page - 1] ?? pages[0];

  return (
    // Ширина — тот же `container`, что у хедера и футера (без своего max-w-*:
    // max-w-6xl перебивал ступенчатую ширину контейнера, и на ~1100px запись была шире шапки).
    // Две колонки на десктопе: контент + сайдбар 18rem. minmax(0,1fr) — колонка
    // контента не раздуется от широкой таблицы/кода. На мобильных сайдбар уходит под контент.
    // Width — the same `container` as the header and footer (no max-w-* of its own:
    // max-w-6xl overrode the container's stepped width, and at ~1100px the post was wider than the header).
    // Two columns on desktop: content + an 18rem sidebar. minmax(0,1fr) — the content column
    // won't blow up because of a wide table/code. On mobile the sidebar goes below the content.
    <div className="container mx-auto grid gap-12 px-4 py-8 lg:grid-cols-[minmax(0,1fr)_18rem]">
      {/* format-* — как post_class(): по нему стили формата в wp-content.css. */}
      {/* format-* — like post_class(): format styles in wp-content.css hook onto it. */}
      {/* has-sidebar — в узкой колонке рядом с сайдбаром alignwide/alignfull не выходят за её края. */}
      {/* has-sidebar — next to the sidebar, alignwide/alignfull stay inside the narrow column. */}
      <article className={cn("has-sidebar min-w-0", `format-${post.format}`)}>
        <JsonLd json={post.seo.schema} />
        <YoastBreadcrumbs schema={post.seo.schema} className="mb-4" />
        <header className="mb-6 grid justify-items-start gap-2">
          <FormatBadge format={post.format} />
          <h1 className="text-3xl font-bold tracking-tight">
            <WpTitle html={post.titleHtml} />
          </h1>
          {dates.date(post.date) && (
            <time
              dateTime={post.date}
              className="text-sm text-muted-foreground"
            >
              {dates.date(post.date)}
            </time>
          )}
        </header>
        {post.image && (
          // preload: миниатюра — самый крупный элемент первого экрана (LCP).
          // preload: the featured image is the largest above-the-fold element (LCP).
          <WpImage
            image={post.image}
            sizes="(min-width: 768px) 720px, 100vw"
            preload
            fit="natural"
            className="mb-8 rounded-lg"
          />
        )}
        {post.protected ? (
          // Запись с паролем: форма или контент после ввода — отдельный динамический блок.
          // A password-protected post: the form or the content after unlocking — a separate dynamic block.
          <Suspense fallback={null}>
            <ProtectedContent postId={post.id} path={post.path}>
              {(html) => <WpRichContent html={html} className={`format-${post.format}`} />}
            </ProtectedContent>
          </Suspense>
        ) : (
          <>
            <WpRichContent
              // Чат: «Имя:» в начале реплики оборачиваем в <strong class="chat-speaker">.
              // Chat: wrap "Name:" at the start of a line in <strong class="chat-speaker">.
              html={post.format === "chat" ? markChatSpeakers(content) : content}
              className={`format-${post.format}`}
            />
            <LinkPages path={post.path} page={page} total={pages.length} />
            <FlexibleSections sections={post.sections} />
          </>
        )}
        <PostTerms categories={post.categories} tags={post.tags} />
        {comments}
      </article>
      {sidebar}
    </div>
  );
}

/**
 * Навигация по страницам записи — аналог wp_link_pages(): «Страницы: 1 2 3».
 * Первая страница — сам адрес записи, остальные — /запись/N.
 *
 * Navigation between post pages — the equivalent of wp_link_pages(): "Pages: 1 2 3".
 * The first page is the post URL itself, the rest are /post/N.
 */
function LinkPages({
  path,
  page,
  total,
}: {
  path: string;
  page: number;
  total: number;
}) {
  if (total <= 1) return null;
  return (
    <nav
      aria-label="Post pages"
      className="mt-8 flex flex-wrap items-center gap-2 border-t pt-6 text-sm"
    >
      <span className="mr-1 text-muted-foreground">Pages:</span>
      {Array.from({ length: total }, (_, i) => i + 1).map((n) =>
        n === page ? (
          <span
            key={n}
            aria-current="page"
            className={buttonVariants({ size: "icon-sm" })}
          >
            {n}
          </span>
        ) : (
          <Link prefetch={true}
            key={n}
            href={n === 1 ? path : `${path}/${n}`}
            className={buttonVariants({ variant: "outline", size: "icon-sm" })}
          >
            {n}
          </Link>
        ),
      )}
    </nav>
  );
}

/**
 * Все рубрики и метки записи — как the_category() / the_tags() в конце single.php.
 * id="post-terms" — сюда ведёт «+N» из карточек в ленте.
 *
 * All of the post's categories and tags — like the_category() / the_tags() at the end of single.php.
 * id="post-terms" — the "+N" in feed cards links here.
 */
function PostTerms({ categories, tags }: { categories: TermLink[]; tags: TermLink[] }) {
  if (categories.length === 0 && tags.length === 0) return null;
  return (
    <footer id="post-terms" className="mt-10 grid scroll-mt-24 gap-4 border-t pt-6 text-sm">
      {categories.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 font-medium text-muted-foreground">Categories</span>
          {categories.map((c) => (
            <Link prefetch={true}
              key={c.id}
              href={c.href}
              className="rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary transition-colors hover:bg-primary hover:text-primary-foreground"
            >
              {c.name}
            </Link>
          ))}
        </div>
      )}
      {tags.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="font-medium text-muted-foreground">Tags</span>
          {tags.map((t) => (
            <Link prefetch={true} key={t.id} href={t.href} className="text-xs text-muted-foreground transition-colors hover:text-foreground">
              #{t.name}
            </Link>
          ))}
        </div>
      )}
    </footer>
  );
}
