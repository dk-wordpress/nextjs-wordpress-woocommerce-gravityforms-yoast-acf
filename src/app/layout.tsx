import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

import { SiteDataStatus } from "@/components/site/site-data-status";
import { NavigationProgress } from "@/components/site/navigation-progress";
import { SiteFooter } from "@/components/site/site-footer";
import { AdminBar } from "@/components/site/admin-bar";
import { SiteHeader } from "@/components/site/site-header";
import { Toaster } from "@/components/site/toaster";
import { ThemeProvider } from "@/components/site/theme-provider";
import { SITE_URL, getReadingSettings, getSiteSettings } from "@/lib/wp";

// next/font скачивает шрифт на этапе сборки и раздаёт его с нашего домена.
// variable — имя CSS-переменной, которую потом использует Tailwind (см. globals.css).
// next/font downloads the font at build time and serves it from our own domain.
// variable is the name of the CSS variable that Tailwind uses later (see globals.css).
const geistSans = Geist({
  variable: "--font-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Метаданные по умолчанию для всего сайта. Страницы могут их переопределять.
// Раньше был статичный `export const metadata`, теперь — generateMetadata():
// async-функция, которая берёт данные из WP. Аналог wp_head(), где тема
// выводит <title> из blogname и <link rel="icon"> из get_site_icon_url().
// getSiteSettings() закэширован ('use cache'), поэтому хедер, футер и метаданные
// делят ОДИН запрос к WP — дублирования нет.
// Site-wide default metadata. Pages can override it.
// It used to be a static `export const metadata`, now it is generateMetadata():
// an async function that fetches data from WP. The equivalent of wp_head(), where the theme
// prints <title> from blogname and <link rel="icon"> from get_site_icon_url().
// getSiteSettings() is cached ('use cache'), so the header, footer and metadata
// share ONE request to WP — no duplication.
// viewport — отдельный экспорт (в Next 14+ его убрали из metadata): цвет панели браузера на телефоне
// под светлую/тёмную тему и color-scheme для нативных контролов (скроллбары, select).
// viewport is a separate export (moved out of metadata in Next 14+): the mobile browser bar color
// for light/dark themes and color-scheme for native controls (scrollbars, select).
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
  colorScheme: "dark light",
};

export async function generateMetadata(): Promise<Metadata> {
  const [{ data: site }, { data: reading }] = await Promise.all([
    getSiteSettings(),
    getReadingSettings(),
  ]);

  // Значок задан в WP → используем его; нет → наш /favicon.ico из public/.
  // (Файл app/favicon.ico перенесён в public/: файловая конвенция app/
  //  добавила бы свой <link rel="icon"> поверх значка из WP.)
  // Site icon set in WP → use it; otherwise → our /favicon.ico from public/.
  // (app/favicon.ico was moved to public/: the app/ file convention
  //  would add its own <link rel="icon"> on top of the WP icon.)
  const icon = site.iconUrl ?? "/favicon.ico";

  return {
    // База для относительных URL в метаданных: canonical "/about" → "https://site/about".
    // Base for relative URLs in metadata: canonical "/about" → "https://site/about".
    metadataBase: new URL(SITE_URL),
    title: {
      default: site.description
        ? `${site.title} — ${site.description}`
        : site.title,
      // Разделитель как у Yoast по умолчанию («-»), чтобы страницы без Yoast-данных (корзина, 404…)
      // выглядели так же, как записи: «Cart - Сайт».
      // The separator matches Yoast's default ("-") so pages without Yoast data (cart, 404…)
      // look the same as posts: "Cart - Site".
      template: `%s - ${site.title}`,
    },
    description: site.description || undefined,
    // «Попросить поисковые системы не индексировать сайт» → <meta name="robots" content="noindex, nofollow">,
    // как делает сам WP через wp_robots_no_robots().
    // "Discourage search engines from indexing this site" → <meta name="robots" content="noindex, nofollow">,
    // just like WP itself does via wp_robots_no_robots().
    robots: reading.blogPublic ? undefined : { index: false, follow: false },
    // Картинка для соцсетей по умолчанию; записи и страницы заменяют её своей из Yoast.
    // Default social image; posts and pages replace it with their own from Yoast.
    openGraph: {
      siteName: site.title,
      type: "website",
      images: [{ url: "/api/og", width: 1200, height: 630, alt: site.title }],
    },
    twitter: { card: "summary_large_image" },
    icons: {
      icon,
      // WP отдаёт значок 512×512 — подходит и для «На экран Домой» в iOS.
      // WP serves a 512×512 icon — good enough for iOS "Add to Home Screen" too.
      apple: site.iconUrl ?? undefined,
    },
  };
}

// LayoutProps<"/"> — глобальный тип, который Next.js генерирует сам по твоим роутам.
// LayoutProps<"/"> is a global type that Next.js generates from your routes.
// Корневой layout ≈ header.php + footer.php: оборачивает КАЖДУЮ страницу,
// а {children} — это то, что в WP выводил бы шаблон между get_header() и get_footer().
// При переходах между страницами layout не перерисовывается — меняется только children.
// The root layout ≈ header.php + footer.php: it wraps EVERY page,
// and {children} is what a WP template would output between get_header() and get_footer().
// On navigation the layout is not re-rendered — only children change.
export default async function RootLayout({ children }: LayoutProps<"/">) {
  // «Язык сайта» из «Настройки → Общие» → <html lang> (скринридеры, переводчик браузера, SEO).
  // "Site Language" from Settings → General → <html lang> (screen readers, browser translation, SEO).
  const { data: site } = await getSiteSettings();
  return (
    // suppressHydrationWarning: next-themes ставит class="dark" на <html> ещё до React,
    // плюс расширения браузера дописывают свои атрибуты. Флаг глушит предупреждение
    // ТОЛЬКО для атрибутов этого тега, не для детей.
    // suppressHydrationWarning: next-themes sets class="dark" on <html> before React does,
    // and browser extensions add their own attributes. The flag silences the warning
    // ONLY for this tag's attributes, not for its children.
    <html
      lang={site.locale}
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body
        // Админ-бар WP показан (класс на <html>) — сдвигаем страницу на его высоту, как html { margin-top: 32px } в WP.
        // WP admin bar shown (class on <html>) — push the page down by its height, like WP's html { margin-top: 32px }.
        className="min-h-full flex flex-col font-sans [.has-admin-bar_&]:pt-8"
      >
        {/*
          attribute="class"   — ставит class="dark" на <html> (так настроен Tailwind в globals.css)
          defaultTheme="dark" — тёмная по умолчанию, пока пользователь не выбрал сам
          enableSystem={false} — не подстраиваемся под тему ОС, только явный выбор
          disableTransitionOnChange — без «переливания» цветов при переключении
          Выбор хранится в localStorage, next-themes применяет его ДО отрисовки — без мигания.
        */}
        {/*
          attribute="class"   — sets class="dark" on <html> (that's how Tailwind is configured in globals.css)
          defaultTheme="dark" — dark by default until the user picks one
          enableSystem={false} — don't follow the OS theme, only an explicit choice
          disableTransitionOnChange — no color "fading" when switching
          The choice is stored in localStorage; next-themes applies it BEFORE paint — no flicker.
        */}
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem={false}
          disableTransitionOnChange
        >
          {/* Skip link: первая точка Tab — прыжок мимо шапки и меню к контенту (WCAG 2.4.1).
              Видна только при фокусе с клавиатуры. Аналог .skip-link в темах WP. */}
          {/* Skip link: the first Tab stop jumps past the header and menu to the content (WCAG 2.4.1).
              Visible only on keyboard focus. Like .skip-link in WP themes. */}
          <a
            href="#content"
            className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-background focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:shadow-lg focus:ring-2 focus:ring-ring"
          >
            Skip to content
          </a>
          <AdminBar />
          <SiteHeader />
          <SiteDataStatus />
          {/* tabIndex={-1}: после перехода по skip link фокус встаёт на main, следующий Tab — уже в контенте. */}
          {/* tabIndex={-1}: after the skip link, focus lands on main and the next Tab goes into the content. */}
          <main id="content" tabIndex={-1} className="flex flex-1 flex-col outline-none">
            {children}
          </main>
          <SiteFooter />
          {/* Плашка «Загрузка…» при переходах. Suspense — потому что внутри useSearchParams:
              без границы Next сделал бы динамическим весь layout. */}
          {/* "Loading…" pill during navigation. Suspense because it uses useSearchParams:
              without a boundary Next would make the whole layout dynamic. */}
          <Suspense fallback={null}>
            <NavigationProgress />
          </Suspense>
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
