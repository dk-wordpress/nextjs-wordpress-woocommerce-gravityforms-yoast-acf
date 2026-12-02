import { BilberrryHero } from "@/components/site/bilberrry-hero";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PageView } from "@/components/wp/page-view";
import { PostList, pagedHref } from "@/components/wp/post-list";
import { toMetadata } from "@/lib/seo";
import { getPage, getPosts, getReadingSettings } from "@/lib/wp";

/**
 * Главная — аналог шаблонной иерархии WP для is_front_page():
 *   «Your homepage displays» = Latest posts  → список записей (home.php / index.php)
 *   «Your homepage displays» = Static page   → выбранная страница (front-page.php / page.php)
 * Все запросы закэшированы ('use cache'), поэтому страница пререндерится статически.
 *
 * Home page — the equivalent of the WP template hierarchy for is_front_page():
 *   "Your homepage displays" = Latest posts  → post list (home.php / index.php)
 *   "Your homepage displays" = Static page   → the chosen page (front-page.php / page.php)
 * All requests are cached ('use cache'), so the page is prerendered statically.
 */
/**
 * Статическая главная — SEO из Yoast этой страницы; «Latest posts» — метаданные из layout.
 *
 * Static front page — SEO from that page's Yoast data; "Latest posts" — metadata from the layout.
 */
export async function generateMetadata(): Promise<Metadata> {
  const { data: reading } = await getReadingSettings();
  if (reading.showOnFront !== "page" || !reading.pageOnFront) return {};
  const { data: page } = await getPage({ id: reading.pageOnFront });
  return page ? toMetadata(page.seo, page.title, reading.blogPublic) : {};
}

export default async function Home() {
  const { data: reading } = await getReadingSettings();

  if (reading.showOnFront === "page" && reading.pageOnFront) {
    const result = await getPage({ id: reading.pageOnFront });
    // Ошибка WP → error.tsx (страница без контента хуже, чем экран «Обновить»).
    // WP error → error.tsx (a page without content is worse than a "Try again" screen).
    // notFound() бросает специальную ошибку → Next покажет 404 (≈ $wp_query->set_404()).
    // notFound() throws a special error → Next renders the 404 page (≈ $wp_query->set_404()).
    if (!result.ok) throw new Error(result.error.message);
    if (!result.data) notFound();
    return <PageView page={result.data} />;
  }

  // Hero — только на ленте блога (не на статической главной). / Hero only on the blog feed.
  return (
    <>
      {/* Тот же контейнер, что у PostList, — ширина как у всего контента; pt-8 — воздух под шапкой.
          Same container as PostList — content width; pt-8 adds air below the header. */}
      <div className="container mx-auto px-4 pt-8">
        <BilberrryHero />
      </div>
      <PostList
      result={await getPosts(1)}
      hrefFor={(n) => pagedHref("", n)}
        search
      />
    </>
  );
}
