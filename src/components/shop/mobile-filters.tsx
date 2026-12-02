"use client";

import { SlidersHorizontalIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

/**
 * Фильтры на мобильных — кнопка «Фильтры» + выезжающая панель (Sheet).
 * children — серверный сайдбар: клиентский компонент может принимать серверные как children,
 * их HTML уже готов, сюда приходит только разметка.
 *
 * Закрытие после выбора фильтра: родитель передаёт key = текущий URL фильтров.
 * Новый URL → новый key → React пересоздаёт компонент, и он снова закрыт. Без useEffect.
 *
 * Mobile filters — a "Filters" button + a slide-out panel (Sheet).
 * children is the server-rendered sidebar: a client component can receive server components as children;
 * their HTML is already rendered, only the markup arrives here.
 *
 * Closing after a filter is picked: the parent passes key = the current filters URL.
 * New URL → new key → React re-creates the component, so it is closed again. No useEffect needed.
 */
export function MobileFilters({
  activeCount,
  children,
}: {
  activeCount: number;
  children: ReactNode;
}) {
  return (
    <Sheet>
      {/* Base UI: вместо asChild — проп render; триггер рендерится как наша Button.
          Base UI: instead of asChild we use the render prop; the trigger renders as our Button. */}
      <SheetTrigger
        render={<Button variant="outline" size="sm" className="lg:hidden" />}
      >
        <SlidersHorizontalIcon />
        Filters
        {activeCount > 0 && (
          <span className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground tabular-nums">
            {activeCount}
          </span>
        )}
      </SheetTrigger>
      <SheetContent side="left" className="w-80 max-w-[85vw]">
        <SheetHeader>
          <SheetTitle>Filters</SheetTitle>
        </SheetHeader>
        <div className="overflow-y-auto px-4 pb-6">{children}</div>
      </SheetContent>
    </Sheet>
  );
}
