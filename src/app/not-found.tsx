import { ArrowRightIcon, HomeIcon, ShoppingBagIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { SearchForm } from "@/components/site/search-form";
import { Button } from "@/components/ui/button";
import { getDateFormatter, getPosts } from "@/lib/wp";

/**
 * Страница 404 — аналог 404.php темы: заголовок, подсказка, поиск и «куда пойти дальше»
 * (главная, магазин, свежие записи — как виджет «Свежие записи» в WP). Свежие записи — из кэша ('use cache'),
 * поэтому страница остаётся статической. not-found.tsx показывается при notFound() и для неизвестных адресов
 * (Proxy делает rewrite на /_not-found со статусом 404).
 *
 * The 404 page — the equivalent of a theme's 404.php: a heading, a hint, search and "where to go next"
 * (home, shop, recent posts — like WP's "Recent Posts" widget). Recent posts come from the cache ('use cache'),
 * so the page stays static. not-found.tsx is shown on notFound() and for unknown URLs
 * (the Proxy rewrites them to /_not-found with status 404).
 */
export const metadata: Metadata = {
  // Как у Yoast: «Page not found - Сайт» (шаблон "%s - Сайт" задаёт layout). / Like Yoast: "Page not found - Site".
  title: "Page not found",
  robots: { index: false },
};

export default async function NotFound() {
  const [posts, dates] = await Promise.all([getPosts(1), getDateFormatter()]);
  const recent = posts.ok ? posts.data.posts.slice(0, 3) : [];

  return (
    <div className="relative isolate flex-1 overflow-hidden">
      {/* Мягкое свечение на фоне — чистый CSS, без картинок. / A soft background glow — pure CSS, no images. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 -top-40 -z-10 mx-auto h-[28rem] max-w-3xl rounded-full bg-gradient-to-br from-primary/25 via-fuchsia-500/10 to-sky-500/20 opacity-70 blur-3xl"
      />
      <div className="container mx-auto grid max-w-2xl justify-items-center gap-6 px-4 py-16 text-center sm:py-24">
        {/* «404» — декоративная: для скринридеров есть h1 и текст ниже. / Decorative "404": the h1 below speaks for it. */}
        <p
          aria-hidden
          className="bg-gradient-to-b from-foreground to-foreground/10 bg-clip-text text-[7rem] leading-none font-black tracking-tighter text-transparent select-none sm:text-[10rem]"
        >
          404
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-balance sm:text-4xl">This page has wandered off</h1>
        <p className="max-w-md text-pretty text-muted-foreground">
          The link may be broken or the page may have been moved or deleted. Try searching, or pick one of the
          places below.
        </p>

        <SearchForm size="lg" className="w-full max-w-md" />

        <div className="flex flex-wrap justify-center gap-3">
          <Button variant="cta" nativeButton={false} render={<Link href="/" />}>
            <HomeIcon aria-hidden />
            Homepage
          </Button>
          <Button variant="outline" nativeButton={false} render={<Link href="/shop" />}>
            <ShoppingBagIcon aria-hidden />
            Shop
          </Button>
        </div>

        {recent.length > 0 && (
          <section aria-labelledby="recent-posts" className="mt-6 grid w-full gap-3 text-left">
            <h2 id="recent-posts" className="text-sm font-medium tracking-wide text-muted-foreground uppercase">
              Recent posts
            </h2>
            <ul className="grid gap-2">
              {recent.map((post) => (
                <li key={post.id}>
                  <Link
                    href={post.href}
                    className="group flex items-center justify-between gap-4 rounded-xl border bg-card/50 px-4 py-3 transition-colors hover:border-foreground/20 hover:bg-card"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{post.title}</span>
                      {dates.date(post.date) && (
                        <time dateTime={post.date} className="text-xs text-muted-foreground">
                          {dates.date(post.date)}
                        </time>
                      )}
                    </span>
                    <ArrowRightIcon
                      aria-hidden
                      className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
