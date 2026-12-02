import { loadEnvConfig } from "@next/env";
import type { NextConfig } from "next";

import { validateEnv } from "./src/lib/env";

// next.config.ts выполняется ДО того, как Next подгрузит .env.local для приложения,
// поэтому загружаем .env* сами (тот же загрузчик, что у Next) — иначе WP_URL здесь пустой.
// next.config.ts runs BEFORE Next loads .env.local for the app,
// so we load .env* ourselves (the same loader Next uses) — otherwise WP_URL is empty here.
loadEnvConfig(__dirname);
// Ошибки в .env — сразу, до сборки. / .env mistakes — right away, before the build.
validateEnv();

const wpUrl = (process.env.WP_URL ?? "https://demo.wpimportexport.com").replace(/\/$/, "");

// WP на локальном домене (Local: headless.local, *.test, localhost) резолвится в 127.0.0.1 —
// Next 16 по умолчанию не оптимизирует картинки с локальных IP (защита от SSRF). Разрешаем только для таких хостов.
// WP on a local domain (Local: headless.local, *.test, localhost) resolves to 127.0.0.1 —
// Next 16 doesn't optimize images from local IPs by default (SSRF protection). Allow it only for such hosts.
const localWp = /^(localhost|127\.0\.0\.1|.+\.(local|test|localhost))$/.test(new URL(wpUrl).hostname);

/**
 * Заголовки безопасности — аналог плагинов вроде «HTTP Headers» в WP, только в коде.
 * CSP без nonce (вариант «Without Nonces» из доки Next): nonce требует динамического рендера
 * КАЖДОЙ страницы и выключил бы статику/PPR. Скрипты остаются 'self' + inline (сами скрипты Next),
 * но закрываем то, что реально опасно: чужие <object>, подмену <base>, отправку форм наружу,
 * встраивание нашего сайта в чужие iframe (кликджекинг).
 *
 * Security headers — like "HTTP Headers"-type plugins in WP, but in code.
 * CSP without a nonce (the "Without Nonces" option from the Next docs): a nonce requires dynamic rendering
 * of EVERY page and would turn off static/PPR. Scripts stay 'self' + inline (Next's own scripts),
 * but we close what is actually dangerous: foreign <object>, <base> hijacking, forms posting elsewhere,
 * embedding our site in someone else's iframe (clickjacking).
 */
const isDev = process.env.NODE_ENV === "development";
const httpsSite = (process.env.SITE_URL ?? "").startsWith("https://");
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  // Картинки из контента WP бывают с любых сайтов (встраивания, Gravatar). / Images in WP content can come from anywhere (embeds, Gravatar).
  "img-src 'self' data: blob: https: " + (wpUrl.startsWith("http://") ? wpUrl : ""),
  "media-src 'self' https: " + (wpUrl.startsWith("http://") ? wpUrl : ""),
  // Видео YouTube/Vimeo/WordPress.tv из записей. / YouTube/Vimeo/WordPress.tv videos from posts.
  "frame-src https:",
  "font-src 'self' data:",
  `connect-src 'self' https://challenges.cloudflare.com${isDev ? " ws:" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
  // На https-сайте — грузить всё только по https. Локально (http://headless.local) это сломало бы картинки.
  // On an https site — load everything over https only. Locally (http://headless.local) it would break images.
  ...(httpsSite ? ["upgrade-insecure-requests"] : []),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  // Браузер не «угадывает» тип файла (защита от MIME-sniffing XSS). / The browser doesn't "guess" the file type.
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Старые браузеры не знают frame-ancestors — дублируем. / Old browsers don't know frame-ancestors — duplicate it.
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  // На чужие сайты уходит только домен, без пути и ?query (там бывают ключи заказов, поисковые запросы).
  // Only the origin goes to other sites, without the path and ?query (those can hold order keys, search queries).
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Сайту не нужны камера/микрофон/геолокация — запрещаем и встроенным iframe. / The site needs no camera/mic/geolocation.
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  // HSTS — только на https (на http браузер его и так игнорирует). / HSTS — only on https.
  ...(httpsSite ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }] : []),
];

const nextConfig: NextConfig = {
  // Не сообщаем всему миру «X-Powered-By: Next.js» (меньше подсказок сканерам).
  // Don't tell the world "X-Powered-By: Next.js" (fewer hints for scanners).
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  // Docker: standalone — server.js + только нужные node_modules (переменную ставит Dockerfile).
  // Vercel и Railway собирают по-своему, им это не нужно.
  // Docker: standalone — server.js + only the required node_modules (the Dockerfile sets the variable).
  // Vercel and Railway build their own way and don't need it.
  ...(process.env.NEXT_OUTPUT === "standalone" ? { output: "standalone" as const } : {}),
  // Новая модель кэша: 'use cache' + cacheLife/cacheTag вместо fetch(..., { next: { revalidate } }).
  // The new caching model: 'use cache' + cacheLife/cacheTag instead of fetch(..., { next: { revalidate } }).
  cacheComponents: true,
  experimental: {
    // Пререндер при сборке шлёт в WordPress сразу много запросов, а shared-хостинг
    // (ограничено число PHP-процессов) отвечает 500. Поэтому: меньше страниц параллельно
    // и повтор упавшей страницы вместо падения всей сборки.
    // Prerendering at build time sends many requests to WordPress at once, and shared hosting
    // (limited number of PHP processes) responds with 500. Hence: fewer pages in parallel
    // and retrying a failed page instead of failing the whole build.
    staticGenerationMaxConcurrency: 2,
    staticGenerationRetryCount: 3,
  },
  images: {
    // next/image оптимизирует (ресайз, WebP/AVIF) только разрешённые внешние картинки.
    // Разрешаем медиатеку WP, и только её — иначе через наш сервер можно было бы
    // прогонять картинки с любого сайта.
    // next/image optimizes (resize, WebP/AVIF) only allowed external images.
    // We allow the WP media library and nothing else — otherwise anyone could
    // push images from any site through our server.
remotePatterns: [new URL(`${wpUrl}/wp-content/uploads/**`)],
    ...(localWp ? { dangerouslyAllowLocalIP: true } : {}),
  },
  partialPrefetching: true,
  async rewrites() {
    return [
      // Карты сайта Yoast с домена фронта: /sitemap_index.xml, /post-sitemap.xml, /post-sitemap2.xml…
      // Отвечает Route Handler app/sitemaps/[file] — адрес в браузере не меняется.
      // Yoast sitemaps from the frontend domain: /sitemap_index.xml, /post-sitemap.xml, /post-sitemap2.xml…
      // The app/sitemaps/[file] Route Handler responds — the URL in the browser doesn't change.
      {
        source: "/:file(sitemap_index\\.xml|[a-z_]+-sitemap\\d*\\.xml)",
        destination: "/sitemaps/:file",
      },
    ];
  },
  turbopack: {
    // У тебя в ~ лежат свой package-lock.json и node_modules — явно говорим, что корень проекта здесь.
    // Your ~ has its own package-lock.json and node_modules — we state explicitly that the project root is here.
    root: __dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
