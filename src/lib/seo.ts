import type { Metadata } from "next";

import type { SeoMeta } from "@/lib/wp";

/**
 * SeoMeta (Yoast) → Metadata Next.js. Аналог того, что Yoast печатает в wp_head().
 * blogPublic — галочка «не индексировать» из «Настройки → Чтение»: она важнее Yoast.
 * (robots страницы ЗАМЕНЯЕТ robots из layout, а не сливается с ним — поэтому учитываем тут.)
 *
 * SeoMeta (Yoast) → Next.js Metadata. Similar to what Yoast prints in wp_head().
 * blogPublic is the "Discourage search engines" checkbox from "Settings → Reading": it beats Yoast.
 * (A page's robots REPLACES the layout's robots rather than merging with it — so we handle it here.)
 */
/** Картинка OG по умолчанию (app/api/og). / Default OG image (app/api/og). */
export const DEFAULT_OG_IMAGE = "/api/og";

export function toMetadata(seo: SeoMeta, fallbackTitle: string, blogPublic: boolean): Metadata {
  const ogImages = seo.ogImage
    ? [
        {
          url: seo.ogImage.url,
          width: seo.ogImage.width ?? undefined,
          height: seo.ogImage.height ?? undefined,
        },
      ]
    : // openGraph страницы ЗАМЕНЯЕТ openGraph из layout целиком — поэтому дефолтную картинку ставим здесь.
      // A page's openGraph REPLACES the layout's entirely — so the default image is set here.
      [{ url: DEFAULT_OG_IMAGE, width: 1200, height: 630 }];

  const description = seo.description || seo.ogDescription;

  return {
    // absolute: Yoast уже собрал «Заголовок - Сайт», шаблон "%s | Сайт" из layout не нужен.
    // absolute: Yoast already built "Title - Site", the layout's "%s | Site" template isn't needed.
    title: seo.title ? { absolute: seo.title } : fallbackTitle,
    // Нет своего описания в Yoast — берём og:description (Yoast заполняет его отрывком записи).
    // Нет и его — ключ НЕ передаём: `description: undefined` у Next затирает описание из layout
    // (там «Краткое описание» сайта), и страница остаётся вовсе без <meta name="description">.
    // No Yoast meta description — use og:description (Yoast fills it with the post excerpt).
    // None either — leave the key OUT: in Next `description: undefined` wipes the layout's description
    // (the site tagline), and the page ends up with no <meta name="description"> at all.
    ...(description && { description }),
    // Путь станет абсолютным URL благодаря metadataBase в layout.
    // The path becomes an absolute URL thanks to metadataBase in the layout.
    alternates: seo.canonicalPath ? { canonical: seo.canonicalPath } : undefined,
    robots: {
      index: blogPublic && !seo.noindex,
      follow: blogPublic && !seo.nofollow,
    },
    // OpenGraph: type "article" допускает даты и автора — как <meta property="article:…"> у Yoast.
    // OpenGraph: type "article" allows dates and author — like Yoast's <meta property="article:…">.
    openGraph: {
      title: seo.ogTitle ?? seo.title ?? fallbackTitle,
      description: seo.ogDescription ?? seo.description ?? undefined,
      url: seo.canonicalPath ?? undefined,
      siteName: seo.siteName ?? undefined,
      locale: seo.locale ?? undefined,
      images: ogImages,
      ...(seo.ogType === "article"
        ? {
            type: "article" as const,
            publishedTime: seo.publishedTime ?? undefined,
            modifiedTime: seo.modifiedTime ?? undefined,
            authors: seo.author ? [seo.author] : undefined,
          }
        : { type: "website" as const }),
    },
    twitter: {
      card: seo.twitterCard === "summary" ? "summary" : "summary_large_image",
      site: seo.twitterSite ?? undefined,
      title: seo.twitterTitle ?? undefined,
      description: seo.twitterDescription ?? undefined,
      // Отдельная картинка для X из Yoast, иначе — та же, что для OpenGraph.
      // A dedicated X image from Yoast, otherwise the same as for OpenGraph.
      images: seo.twitterImage ? [seo.twitterImage] : ogImages?.map((i) => i.url),
    },
  };
}

/**
 * Заголовок N-й страницы (пагинация ленты, архива, многостраничной записи) — как у Yoast:
 * «Markup Archives - Page 2 - Сайт». Номер вставляем перед « - Сайт»; title без сайта
 * (его допишет шаблон layout "%s - Сайт") — просто добавляем « - Page N».
 *
 * The title of page N (feed, archive or multi-page post pagination) — like Yoast:
 * "Markup Archives - Page 2 - Site". The number goes before " - Site"; a title without the site
 * (the layout template "%s - Site" adds it) just gets " - Page N".
 */
export function pagedTitle(title: Metadata["title"], n: number): Metadata["title"] {
  if (n <= 1 || !title) return title;
  if (typeof title === "object" && "absolute" in title && title.absolute) {
    const t = title.absolute;
    const i = t.lastIndexOf(" - ");
    return { absolute: i > 0 ? `${t.slice(0, i)} - Page ${n}${t.slice(i)}` : `${t} - Page ${n}` };
  }
  return typeof title === "string" ? `${title} - Page ${n}` : title;
}
