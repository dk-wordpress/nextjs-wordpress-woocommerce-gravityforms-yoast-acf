"use client";

import { useEffect } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { navigationProgress } from "@/lib/navigation-progress";
import { cn } from "@/lib/utils";

/**
 * Невидимый «держатель» индикатора загрузки: пока он смонтирован, плашка
 * «Загрузка страницы…» горит. Кладём его в fallback у <Suspense> — React показывает
 * fallback, пока стримится контент, и убирает, когда контент готов (эффект — «отпустить»).
 *
 * An invisible "holder" for the loading indicator: while it is mounted, the
 * "Loading page…" pill stays on. We put it into a <Suspense> fallback — React shows the
 * fallback while content streams and removes it when content is ready (the effect cleanup "releases" it).
 */
export function LoadingHold() {
  useEffect(() => navigationProgress.hold(), []);
  return null;
}

type FallbackVariant = "article" | "list" | "grid" | "plain";

/**
 * Заглушка страницы для <Suspense fallback>: скелетон в форме будущего контента + держатель индикатора.
 * Закэшированная часть (шапка, футер) уже на экране, а вместо «дорисовываемой» — серые пульсирующие блоки,
 * а не пустое место: страница ощущается мгновенной (как skeleton screens в Gutenberg/Woo admin).
 * variant: article — запись/страница/товар, list — архив записей, grid — каталог, plain — без скелетона (формы).
 *
 * Page placeholder for <Suspense fallback>: a skeleton shaped like the coming content + the indicator holder.
 * The cached part (header, footer) is already on screen, and instead of the streamed part we show pulsing
 * grey blocks, not empty space — the page feels instant.
 * variant: article — post/page/product, list — post archive, grid — catalogue, plain — no skeleton (forms).
 */
export function PageFallback({ className, variant = "article" }: { className?: string; variant?: FallbackVariant }) {
  return (
    // min-h-dvh: пока грузится контент, футер ниже экрана — когда страница придёт, он не «прыгнет» (CLS).
    // min-h-dvh: while content loads the footer stays below the fold — it won't jump when the page arrives (CLS).
    <div className={cn("container mx-auto min-h-dvh flex-1 px-4 py-8", className)} aria-busy="true" aria-label="Loading">
      <LoadingHold />
      {variant === "article" && <ArticleSkeleton />}
      {variant === "list" && <ListSkeleton />}
      {variant === "grid" && <GridSkeleton />}
    </div>
  );
}

/** Строки текста разной длины — как абзац. / Text lines of varying length — like a paragraph. */
function Lines({ count = 4 }: { count?: number }) {
  const widths = ["w-full", "w-11/12", "w-10/12", "w-9/12", "w-full", "w-8/12"];
  return (
    <div className="grid gap-2.5">
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} className={cn("h-4", widths[i % widths.length])} />
      ))}
    </div>
  );
}

function ArticleSkeleton() {
  return (
    <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="grid content-start gap-6">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-10 w-3/4" />
        <Skeleton className="h-4 w-32" />
        <Skeleton className="aspect-video w-full rounded-lg" />
        <Lines count={6} />
        <Lines count={4} />
      </div>
      <SidebarSkeleton />
    </div>
  );
}

function SidebarSkeleton() {
  return (
    <div className="hidden content-start gap-4 lg:grid">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-9 w-full" />
      <Skeleton className="mt-4 h-4 w-28" />
      <Lines count={6} />
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className="grid gap-8">
      <Skeleton className="h-9 w-1/2" />
      {Array.from({ length: 3 }, (_, i) => (
        <div key={i} className="grid gap-4 rounded-xl border p-4 sm:grid-cols-[16rem_1fr]">
          <Skeleton className="aspect-video w-full rounded-lg" />
          <div className="grid content-start gap-3">
            <Skeleton className="h-6 w-2/3" />
            <Skeleton className="h-4 w-28" />
            <Lines count={3} />
          </div>
        </div>
      ))}
    </div>
  );
}

function GridSkeleton() {
  return (
    <div className="grid gap-6">
      <Skeleton className="h-9 w-1/3" />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="grid gap-3">
            <Skeleton className="aspect-square w-full rounded-lg" />
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-1/3" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Скелетон блока комментариев. / Comments block skeleton. */
export function CommentsSkeleton() {
  return (
    <div className="grid gap-6" aria-busy="true" aria-label="Loading comments">
      <Skeleton className="h-7 w-48" />
      {Array.from({ length: 2 }, (_, i) => (
        <div key={i} className="flex gap-3">
          <Skeleton className="size-10 shrink-0 rounded-full" />
          <div className="grid flex-1 gap-2">
            <Skeleton className="h-4 w-40" />
            <Lines count={2} />
          </div>
        </div>
      ))}
    </div>
  );
}
