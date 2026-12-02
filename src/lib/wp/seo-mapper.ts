import "server-only";

import { SITE_URL, WP_URL } from "./config";
import type { SeoMeta } from "./types";
import { decodeEntities, rewriteWpUrls, toHref } from "./utils";

/**
 * Общий мапер Yoast → SeoMeta для REST и GraphQL. Каждая сторона только переименовывает свои поля
 * (yoast_head_json.og_title / seo.opengraphTitle) в SeoFields, а нормализация — здесь, одна на двоих:
 * декодирование сущностей (&amp; → &), пустые строки → null, canonical → путь фронта, домен WP → домен фронта в schema.
 * Раньше у REST и GraphQL было по своей копии, и они разошлись (GraphQL не декодировал &amp; в заголовках).
 *
 * The shared Yoast → SeoMeta mapper for REST and GraphQL. Each side only renames its own fields
 * (yoast_head_json.og_title / seo.opengraphTitle) into SeoFields; normalization lives here, once for both:
 * decoding entities (&amp; → &), empty strings → null, canonical → frontend path, WP domain → frontend domain in schema.
 * REST and GraphQL used to have a copy each, and they drifted (GraphQL didn't decode &amp; in titles).
 */
export interface SeoFields {
  title?: string | null;
  description?: string | null;
  canonical?: string | null;
  noindex?: boolean;
  nofollow?: boolean;
  ogTitle?: string | null;
  ogDescription?: string | null;
  ogType?: string | null;
  ogImage?: { url: string; alt?: string | null; width?: number | null; height?: number | null } | null;
  twitterTitle?: string | null;
  twitterDescription?: string | null;
  twitterImage?: string | null;
  twitterCard?: string | null;
  twitterSite?: string | null;
  siteName?: string | null;
  locale?: string | null;
  publishedTime?: string | null;
  modifiedTime?: string | null;
  author?: string | null;
  /** JSON-LD строкой. / JSON-LD as a string. */
  schema?: string | null;
}

const text = (v: string | null | undefined) => (v ? decodeEntities(v) : null);
const plain = (v: string | null | undefined) => v || null;

export function buildSeoMeta(f: SeoFields | null | undefined, path: string): SeoMeta {
  return {
    title: text(f?.title),
    description: text(f?.description),
    canonicalPath: f?.canonical ? toHref(f.canonical, WP_URL).href : path,
    noindex: !!f?.noindex,
    nofollow: !!f?.nofollow,
    ogTitle: text(f?.ogTitle),
    ogDescription: text(f?.ogDescription),
    ogType: f?.ogType === "article" ? "article" : "website",
    ogImage: f?.ogImage?.url
      ? { url: f.ogImage.url, alt: f.ogImage.alt ?? "", width: f.ogImage.width ?? null, height: f.ogImage.height ?? null }
      : null,
    twitterTitle: text(f?.twitterTitle),
    twitterDescription: text(f?.twitterDescription),
    twitterImage: plain(f?.twitterImage),
    twitterCard: plain(f?.twitterCard),
    twitterSite: plain(f?.twitterSite),
    siteName: text(f?.siteName),
    locale: plain(f?.locale),
    publishedTime: plain(f?.publishedTime),
    modifiedTime: plain(f?.modifiedTime),
    author: text(f?.author),
    schema: f?.schema ? rewriteWpUrls(f.schema, WP_URL, SITE_URL) : null,
  };
}
