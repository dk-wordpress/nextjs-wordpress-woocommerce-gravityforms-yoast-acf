"use client";

import { useEffect } from "react";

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

/**
 * Заглушка страницы для <Suspense fallback>: пустое место + держатель индикатора.
 *
 * Page placeholder for <Suspense fallback>: empty space + the indicator holder.
 */
export function PageFallback({ className }: { className?: string }) {
  return (
    // min-h-dvh: пока грузится контент, футер ниже экрана — когда страница придёт, он не «прыгнет» (CLS).
    // min-h-dvh: while content loads the footer stays below the fold — it won't jump when the page arrives (CLS).
    <div className={cn("container mx-auto min-h-dvh flex-1 px-4 py-8", className)} aria-busy="true">
      <LoadingHold />
    </div>
  );
}
