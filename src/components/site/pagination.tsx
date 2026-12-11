import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import Link from "next/link";

import { Button, buttonVariants } from "@/components/ui/button";

/**
 * Номера страниц, как paginate_links() с end_size = 1, mid_size = 2:
 * первая и последняя всегда, вокруг текущей — по две, пропуски — «…».
 * 10 страниц, текущая 5 → [1, "…", 3, 4, 5, 6, 7, "…", 10].
 *
 * Page numbers, like paginate_links() with end_size = 1, mid_size = 2:
 * first and last always, two on each side of the current one, gaps — "…".
 * 10 pages, current 5 → [1, "…", 3, 4, 5, 6, 7, "…", 10].
 */
function pageNumbers(page: number, total: number): (number | "…")[] {
  const result: (number | "…")[] = [];
  for (let n = 1; n <= total; n++) {
    if (n === 1 || n === total || Math.abs(n - page) <= 2) result.push(n);
    else if (result.at(-1) !== "…") result.push("…");
  }
  return result;
}

// prefetch={true} у всех ссылок: по умолчанию Next заранее грузит только общий «каркас» маршрута
// (/page/[n]), а контент конкретной страницы запрашивал уже по клику — у функции на сервере, поэтому
// мелькал скелетон. С prefetch={true} контент страницы берётся заранее из кэша CDN, и клик открывает её сразу.
// prefetch={true} on every link: by default Next prefetches only the route's shared "shell"
// (/page/[n]) and requested the specific page's content on click — from a server function, hence
// the skeleton flash. With prefetch={true} the page content comes ahead of time from the CDN cache.
export function Pagination({
  hrefFor: href,
  page,
  totalPages,
  label = "Posts navigation",
}: {
  hrefFor: (page: number) => string;
  page: number;
  totalPages: number;
  /** aria-label навигации: «Страницы записей», «Страницы каталога». / Navigation aria-label: "Posts navigation", "Products navigation". */
  label?: string;
}) {
  if (totalPages <= 1) return null;

  return (
    <nav aria-label={label} className="flex flex-wrap items-center justify-center gap-1">
      {page > 1 && (
        <Button variant="ghost" size="icon" nativeButton={false} aria-label="Previous page" render={<Link prefetch={true} href={href(page - 1)} />}>
          <ChevronLeftIcon />
        </Button>
      )}
      {pageNumbers(page, totalPages).map((n, i) =>
        n === "…" ? (
          <span key={`gap-${i}`} className="px-2 text-muted-foreground" aria-hidden>
            …
          </span>
        ) : n === page ? (
          // Текущая — не ссылка, а отметка aria-current (как span.current в WP).
          // The current one is not a link but an aria-current marker (like span.current in WP).
          <span key={n} aria-current="page" className={buttonVariants({ variant: "default", size: "icon" })}>
            {n}
          </span>
        ) : (
          <Button key={n} variant="ghost" size="icon" nativeButton={false} aria-label={`Page ${n}`} render={<Link prefetch={true} href={href(n)} />}>
            {n}
          </Button>
        ),
      )}
      {page < totalPages && (
        <Button variant="ghost" size="icon" nativeButton={false} aria-label="Next page" render={<Link prefetch={true} href={href(page + 1)} />}>
          <ChevronRightIcon />
        </Button>
      )}
    </nav>
  );
}
