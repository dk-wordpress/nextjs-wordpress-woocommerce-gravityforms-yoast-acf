import { ArrowRightIcon, ExternalLinkIcon, QuoteIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { SearchForm } from "@/components/site/search-form";
import { Pagination } from "@/components/site/pagination";
import { WpDataAlert } from "@/components/site/wp-data-alert";
import { cn } from "@/lib/utils";
import { cardTeaser } from "@/lib/wp/utils";
import { getDateFormatter, type PostList as PostListData, type PostSummary, type TermLink, type WpImage as WpImageData, type WpResult } from "@/lib/wp";

import { FormatBadge, linkHost } from "./post-format";
import { WpContent, WpTitle } from "./wp-content";
import { WpImage } from "./wp-image";

/**
 * Ссылка на N-ю страницу: "/blog/page/2", а первая — просто "/blog". Как get_pagenum_link().
 *
 * Link to page N: "/blog/page/2", while the first one is just "/blog". Like get_pagenum_link().
 */
export function pagedHref(basePath: string, n: number): string {
  return n === 1 ? basePath || "/" : `${basePath}/page/${n}`;
}

/**
 * Список записей — аналог цикла `while ( have_posts() )` в index.php / home.php / archive.php.
 * hrefFor — как строить ссылки пагинации. Функцию можно передать пропом, потому что
 * PostList — серверный компонент (в клиентский функции так не передать — не сериализуются).
 *
 * Post list — the equivalent of the `while ( have_posts() )` loop in index.php / home.php / archive.php.
 * hrefFor — how to build pagination links. A function can be passed as a prop because
 * PostList is a server component (you can't pass functions to a client one — they can't be serialized).
 */
export function PostList({
  result,
  hrefFor,
  title,
  eyebrow,
  description,
  breadcrumbs,
  search = false,
  emptyText = "No posts yet.",
  className,
}: {
  result: WpResult<PostListData>;
  hrefFor: (page: number) => string;
  title?: string;
  /** Надпись над заголовком: «Рубрика», «Метка», «Поиск». / Label above the title: "Category", "Tag", "Search". */
  eyebrow?: string;
  /** HTML описания (term_description). / Description HTML (term_description). */
  description?: string;
  /** Слот для хлебных крошек — над заголовком. / Slot for breadcrumbs — above the title. */
  breadcrumbs?: ReactNode;
  /** Крупная форма поиска под заголовком — для главной ленты блога. / Large search form under the title — for the main blog feed. */
  search?: boolean;
  emptyText?: string;
  /** Доп. классы обёртки (например, ширина). / Extra wrapper classes (e.g. width). */
  className?: string;
}) {
  const { posts, page, totalPages } = result.data;

  return (
    <div className={cn("container mx-auto grid gap-8 px-4 py-8", className)}>
      {(title || description || breadcrumbs || search) && (
        <header className="grid gap-3">
          {breadcrumbs}
          {eyebrow && (
            <p className="text-sm font-medium tracking-wide text-muted-foreground uppercase">
              {eyebrow}
            </p>
          )}
          {title && <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>}
          {description && <WpContent html={description} className="text-muted-foreground" />}
          {search && (
            <SearchForm size="lg" placeholder="Search the blog…" className="mt-3 max-w-xl" />
          )}
        </header>
      )}

      {/* WP не ответил — общая плашка с кнопкой «Обновить». */}
      {/* WP didn't respond — the shared banner with a "Refresh" button. */}
      {!result.ok && <WpDataAlert results={[result]} />}

      {result.ok && posts.length === 0 && <p className="text-muted-foreground">{emptyText}</p>}

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {posts.map((post, index) => (
          <PostCard
            key={post.id}
            post={post}
            // Первая запись первой страницы — «главная»: на всю ширину, если есть картинка.
            // The first post on the first page is "featured": full width if it has an image.
            featured={page === 1 && index === 0}
            // preload только у карточек первого экрана (LCP).
            // preload only for above-the-fold cards (LCP).
            preload={index < 2}
          />
        ))}
      </div>

      <Pagination hrefFor={hrefFor} page={page} totalPages={totalPages} />
    </div>
  );
}

/**
 * Карточка записи. Вся карточка кликабельна — приём «растянутая ссылка» (stretched link):
 * у ссылки в заголовке псевдоэлемент ::after растянут на всю карточку (absolute inset-0).
 * Плюсы: одна ссылка на карточку (а не три — картинка, заголовок, «читать»),
 * скринридер читает её текст — заголовок, а кликнуть можно куда угодно, в т.ч. по картинке.
 * `group` + `group-hover:` — стили детей при наведении на родителя (как .card:hover .img в CSS).
 *
 * Post card. The whole card is clickable — the "stretched link" technique:
 * the title link's ::after pseudo-element is stretched over the whole card (absolute inset-0).
 * Pros: one link per card (not three — image, title, "read"),
 * a screen reader reads its text — the title, yet you can click anywhere, including the image.
 * `group` + `group-hover:` — child styles on parent hover (like .card:hover .img in CSS).
 */
async function PostCard({
  post,
  featured,
  preload,
}: {
  post: PostSummary;
  featured: boolean;
  preload: boolean;
}) {
  // Формат даты/времени, часовой пояс и язык — из «Настройки → Общие» WP. / From WP Settings → General.
  const dates = await getDateFormatter();
  const date = dates.date(post.date);
  const { format } = post;
  // Что показать сверху: миниатюра, иначе медиа из контента (для image/gallery/video/audio).
  // What to show on top: the featured image, otherwise media from the content (for image/gallery/video/audio).
  const visual = postVisual(post);
  // aside и status в WP выводятся без заголовка — главное в них сам текст.
  // aside and status are shown without a title in WP — the text itself is what matters.
  const titleless = format === "aside" || format === "status";
  // Тизер до <!--more--> с блоками Гутенберга (кнопки, колонки…) → в карточке только текст.
  // A teaser before <!--more--> with Gutenberg blocks (buttons, columns…) → text only in the card.
  const teaser = post.excerptKind === "more" ? cardTeaser(post.excerpt) : { html: post.excerpt, plain: false };
  // Закреплённая запись — hero: на всю ширину сетки даже без картинки (как блок «Featured» в темах WP).
  // A sticky post is a hero: full grid width even without an image (like a "Featured" block in WP themes).
  const hero = post.sticky;

  return (
    <article
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-xl border bg-card text-card-foreground shadow-xs",
        "transition duration-300 hover:-translate-y-1 hover:border-primary/30 hover:shadow-xl",
        // focus-within — подсветка, когда на ссылку внутри перешли с клавиатуры (Tab).
        // focus-within — highlight when a link inside is focused via keyboard (Tab).
        "focus-within:ring-2 focus-within:ring-ring",
        // Класс формата — как post_class() в WP: format-quote, format-video…
        // Format class — like post_class() in WP: format-quote, format-video…
        `format-${format}`,
        (featured || hero) && visual && "sm:col-span-2 lg:col-span-3 lg:grid lg:grid-cols-5",
        hero && !visual && "sm:col-span-2 lg:col-span-3",
        // Без картинки: мягкий градиент и акцентная полоска сверху — карточка не пустая.
        // No image: a soft gradient and an accent stripe on top — so the card isn't empty.
        !visual &&
          format !== "quote" &&
          "bg-linear-to-br from-primary/[0.06] via-card to-card before:absolute before:inset-x-0 before:top-0 before:h-1 before:bg-linear-to-r before:from-primary/70 before:to-primary/10 before:content-['']",
        // Цитата и статус — «цветные» карточки, их видно в ленте сразу.
        // Рубрики/метки внутри цитаты перекрашиваем под тёмный фон через вложенные селекторы [&_…].
        // Quote and status are "colored" cards, visible in the feed right away.
        // Categories/tags inside a quote are recolored for the dark background via nested selectors [&_…].
        format === "quote" &&
          "border-primary bg-primary text-primary-foreground [&_.term-category]:bg-primary-foreground/15 [&_.term-category]:text-primary-foreground [&_.term-tag]:text-primary-foreground/70",
        format === "status" && "bg-linear-to-br from-sky-500/15 via-card to-card before:from-sky-500",
      )}
    >
      {visual && (
        <div className={cn("relative", featured && "lg:col-span-3")}>
          {visual === "embed" && post.media?.kind === "embed" ? (
            // Плеер должен быть кликабельным → поднимаем над растянутой ссылкой (z-10).
            // The player must be clickable → lift it above the stretched link (z-10).
            // dangerouslySetInnerHTML — вставка HTML из WP как есть (≈ echo без esc_html()).
            // dangerouslySetInnerHTML — inserts HTML from WP as-is (≈ echo without esc_html()).
            <div
              className={cn(
                "wp-embed relative z-10 bg-black",
                format === "video" ? "aspect-video [&_iframe]:size-full [&_video]:size-full" : "p-4 [&_audio]:w-full",
              )}
              dangerouslySetInnerHTML={{ __html: post.media.html }}
            />
          ) : visual === "gallery" && post.media?.kind === "images" ? (
            <GalleryPreview images={post.media.images} preload={preload} />
          ) : (
            <WpImage
              image={visual === "image" && post.media?.kind === "images" ? post.media.images[0] : post.image!}
              sizes={featured ? "(min-width: 1024px) 60vw, 100vw" : "(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"}
              preload={preload}
              className={cn(featured && "lg:aspect-auto lg:h-full lg:min-h-80")}
              imgClassName="transition duration-500 group-hover:scale-105"
            />
          )}
          <FormatBadge format={format} className="pointer-events-none absolute top-3 left-3 z-20" />
        </div>
      )}

      <div
        className={cn(
          "flex flex-1 flex-col gap-3 p-5",
          (featured || hero) && visual && "lg:col-span-2 lg:justify-center lg:p-8",
          hero && !visual && "gap-4 sm:p-8 lg:p-10",
        )}
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {!visual && <FormatBadge format={format} />}
          {/* Метка закреплённой записи — как класс .sticky и надпись «Featured» в темах WP. */}
          {/* Sticky post label — like the .sticky class and "Featured" label in WP themes. */}
          {post.sticky && (
            <span className="rounded-full bg-primary px-2.5 py-0.5 text-xs font-medium text-primary-foreground">Featured</span>
          )}
          <TermLinks terms={post.categories} max={2} variant="category" moreHref={post.href} />
          {date && (
            <time
              dateTime={post.date}
              className={cn("text-xs font-medium tracking-wide uppercase", format === "quote" ? "text-primary-foreground/70" : "text-muted-foreground")}
            >
              {date}
            </time>
          )}
        </div>

        {/* Цитата: отрывок — крупным курсивом с кавычкой; заголовок уходит вниз мелко. */}
        {/* Quote: the excerpt in large italics with a quote mark; the title goes below, small. */}
        {format === "quote" && (
          <blockquote className="relative pl-8 text-lg leading-snug font-medium italic">
            <QuoteIcon className="absolute top-0 left-0 size-6 opacity-50" aria-hidden />
            <WpContent html={post.excerpt} className="line-clamp-5" />
          </blockquote>
        )}

        <h2
          className={cn(
            "font-semibold tracking-tight text-balance transition-colors",
            format === "quote" ? "text-sm opacity-80" : "group-hover:text-primary",
            (featured || hero) && visual ? "text-2xl lg:text-3xl" : format !== "quote" && "text-lg",
            !visual && !featured && format !== "quote" && "text-xl",
            hero && !visual && "max-w-3xl text-3xl lg:text-4xl",
            // Заголовок есть для скринридеров и для ссылки, но не виден (как в темах WP).
            // The title exists for screen readers and for the link, but is not visible (like in WP themes).
            titleless && "sr-only",
          )}
        >
          <Link href={post.href} prefetch={true} className="outline-none after:absolute after:inset-0 after:content-['']">
            {format === "quote" && "— "}
            <WpTitle html={post.titleHtml} />
          </Link>
        </h2>

        {format !== "quote" && (
          <WpContent
            html={teaser.html}
            className={cn(
              "text-sm text-muted-foreground",
              // Ссылки внутри тизера/ручного отрывка кликабельны — над растянутой ссылкой карточки.
              // Links inside the teaser/manual excerpt are clickable — above the card's stretched link.
              "[&_a]:relative [&_a]:z-10",
              // Автоотрывок обрезаем визуально; ручной и тизер до <!--more--> — целиком, как в WP.
              // Тизер с блоками Гутенберга превращён в текст — его тоже обрезаем.
              // The auto excerpt is clamped visually; a manual one and a teaser before <!--more--> are shown in full, like in WP.
              // A teaser with Gutenberg blocks is turned into text — clamp it too.
              (post.excerptKind === "auto" || teaser.plain) && (featured ? "line-clamp-5" : "line-clamp-3"),
              hero && !visual && "max-w-3xl text-base",
              format === "aside" && "line-clamp-6 text-base text-foreground",
              format === "status" && "line-clamp-6 text-lg leading-snug font-medium text-foreground",
              format === "chat" && "line-clamp-4 rounded-lg bg-muted px-3 py-2 font-mono text-xs",
            )}
          />
        )}

        {/* Ссылка: адрес наружу отдельной кнопкой поверх карточки. */}
        {/* Link: the external URL as a separate button on top of the card. */}
        {format === "link" && post.linkUrl && (
          <a
            href={post.linkUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="relative z-10 inline-flex w-fit items-center gap-1.5 rounded-full border bg-background px-3 py-1 text-sm font-medium transition-colors hover:border-primary hover:text-primary"
          >
            <ExternalLinkIcon className="size-3.5" aria-hidden />
            {linkHost(post.linkUrl)}
          </a>
        )}

        <div className="mt-auto grid gap-3 pt-2">
          <TermLinks terms={post.tags} max={4} variant="tag" moreHref={post.href} />
          {post.excerptKind === "more" ? (
            // Тизер до <!--more-->: настоящая ссылка на продолжение — к якорю #more-ID, как the_content( 'Continue reading' ).
            // Teaser before <!--more-->: a real "continue" link — to the #more-ID anchor, like the_content( 'Continue reading' ).
            <Link
              href={`${post.href}#more-${post.id}`}
              className="relative z-10 inline-flex w-fit items-center gap-1 text-sm font-medium text-primary hover:underline"
            >
              Continue reading
              <span className="sr-only"> “{post.title}”</span>
              <ArrowRightIcon className="size-4 transition-transform group-hover:translate-x-1" />
            </Link>
          ) : (
            <span
              aria-hidden
              className={cn("inline-flex items-center gap-1 text-sm font-medium", format === "quote" ? "text-primary-foreground" : "text-primary")}
            >
              Read more
              <ArrowRightIcon className="size-4 transition-transform group-hover:translate-x-1" />
            </span>
          )}
        </div>
      </div>
    </article>
  );
}

/**
 * Превью галереи: 2 картинки — две колонки, 3 — большая слева + две справа, 4 — сетка 2×2.
 * Как «мозаика» get_post_gallery() в темах.
 *
 * Gallery preview: 2 images — two columns, 3 — a large one on the left + two on the right, 4 — a 2×2 grid.
 * Like the get_post_gallery() "mosaic" in themes.
 */
function GalleryPreview({ images, preload }: { images: WpImageData[]; preload: boolean }) {
  return (
    <div className="grid aspect-video grid-cols-2 grid-rows-2 gap-0.5 overflow-hidden bg-muted">
      {images.map((img, i) => (
        <WpImage
          key={img.url}
          image={img}
          sizes="(min-width: 1024px) 17vw, 50vw"
          preload={preload && i === 0}
          className={cn(
            "aspect-auto h-full",
            (images.length === 2 || (images.length === 3 && i === 0)) && "row-span-2",
          )}
          imgClassName="transition duration-500 group-hover:scale-105"
        />
      ))}
    </div>
  );
}

/**
 * Какой «визуал» у карточки: миниатюра важнее медиа из контента.
 *
 * Which "visual" the card has: the featured image wins over media from the content.
 */
function postVisual(post: PostSummary): "featured" | "image" | "gallery" | "embed" | null {
  if (post.image) return "featured";
  if (!post.media) return null;
  if (post.media.kind === "embed") return "embed";
  return post.format === "gallery" && post.media.images.length > 1 ? "gallery" : "image";
}

/**
 * Рубрики (плашки) или метки (#тег) записи — как the_category() / the_tags().
 * relative z-10 поднимает ссылки НАД растянутой ссылкой карточки (after:inset-0),
 * иначе клик по рубрике открыл бы запись. max — сколько показать, остальное «+N».
 *
 * Post categories (pills) or tags (#tag) — like the_category() / the_tags().
 * relative z-10 lifts the links ABOVE the card's stretched link (after:inset-0),
 * otherwise clicking a category would open the post. max — how many to show, the rest is "+N".
 */
function TermLinks({
  terms,
  max,
  variant,
  moreHref,
}: {
  terms: TermLink[];
  max: number;
  variant: "category" | "tag";
  /** Куда ведёт «+N» — на запись, к полному списку (#post-terms). / Where "+N" leads — the post's full list. */
  moreHref?: string;
}) {
  if (terms.length === 0) return null;
  const shown = terms.slice(0, max);
  const rest = terms.length - shown.length;

  return (
    <ul
      aria-label={variant === "category" ? "Categories" : "Tags"}
      className="relative z-10 flex flex-wrap items-center gap-1.5"
    >
      {shown.map((term) => (
        <li key={term.id}>
          <Link prefetch={true}
            href={term.href}
            className={cn(
              "inline-flex rounded-full text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              // Маркеры для перекраски на «цветных» карточках (см. format-quote).
              // Markers for recoloring on "colored" cards (see format-quote).
              variant === "category" ? "term-category" : "term-tag",
              variant === "category"
                ? "bg-primary/10 px-2.5 py-0.5 text-primary hover:bg-primary hover:text-primary-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {variant === "tag" && "#"}
            {term.name}
          </Link>
        </li>
      ))}
      {rest > 0 && (
        <li>
          {/* «+N»: пунктирная «таблетка» — видно, что это не тег, а «ещё»; ведёт к полному списку в записи. */}
          {/* "+N": a dashed pill — clearly "more", not a tag; leads to the full list in the post. */}
          <Link
            href={moreHref ? `${moreHref}#post-terms` : "#"}
            title={moreLabel(rest, variant)}
            aria-label={moreLabel(rest, variant)}
            className="inline-flex items-center rounded-full border border-dashed border-primary/40 bg-gradient-to-r from-primary/10 to-fuchsia-500/10 px-2 py-0.5 text-[11px] font-semibold text-primary tabular-nums transition-all hover:scale-105 hover:border-solid hover:border-primary hover:from-primary hover:to-primary hover:text-primary-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            +{rest}
          </Link>
        </li>
      )}
    </ul>
  );
}

/** «1 more tag» / «31 more tags». */
function moreLabel(n: number, variant: "category" | "tag"): string {
  const noun = variant === "category" ? (n === 1 ? "category" : "categories") : n === 1 ? "tag" : "tags";
  return `${n} more ${noun}`;
}
