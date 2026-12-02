import { StarIcon } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * Звёзды рейтинга 0–5 (как wc_get_rating_html). Дробная часть — частично закрашенная звезда:
 * поверх серых звёзд лежат жёлтые, обрезанные по ширине в процентах.
 *
 * Rating stars 0–5 (like wc_get_rating_html). The fractional part is a partially filled star:
 * yellow stars sit on top of grey ones, clipped to a percentage width.
 * Нет "use client" → серверный компонент: только HTML, без JS в браузере.
 * No "use client" → a server component: HTML only, no JS shipped to the browser.
 */
export function StarRating({
  rating,
  className,
}: {
  rating: number;
  className?: string;
}) {
  const stars = Array.from({ length: 5 }, (_, i) => (
    <StarIcon key={i} className="size-full" />
  ));
  return (
    <span
      role="img"
      aria-label={`Rated ${rating.toFixed(1)} out of 5`}
      className={cn(
        "relative inline-grid h-3.5 w-[5.25rem] grid-cols-5 gap-0.5",
        className,
      )}
    >
      <span className="col-span-5 row-start-1 grid grid-cols-5 gap-0.5 text-muted-foreground/40">
        {stars}
      </span>
      <span
        className="col-span-5 row-start-1 grid grid-cols-5 gap-0.5 overflow-hidden text-amber-500 [&_svg]:fill-current"
        style={{ clipPath: `inset(0 ${100 - (rating / 5) * 100}% 0 0)` }}
      >
        {stars}
      </span>
    </span>
  );
}
