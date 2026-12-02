"use client";

import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";

import { LoadingImage } from "@/components/site/loading-image";
import { cn } from "@/lib/utils";
import type { WpImage } from "@/lib/wp/types";

const SIZES = "(min-width: 1280px) 25vw, (min-width: 640px) 45vw, 100vw";

/**
 * Карусель картинок в карточке товара (главная + галерея).
 *
 * Прокрутку делает сам браузер — CSS scroll-snap: лента картинок с overflow-x и
 * «примагничиванием» к каждому слайду. Свайп на телефоне, трекпад, клавиатура работают
 * без JS-библиотеки. JS нужен только для стрелок и точек (какой слайд сейчас виден).
 *
 * Карусель лежит над «растянутой» ссылкой карточки (z-10), поэтому каждый слайд —
 * сам ссылка на товар (tabIndex=-1: для клавиатуры ссылка одна — в названии).
 *
 * Image carousel in a product card (main image + gallery).
 * 
 * The browser does the scrolling itself — CSS scroll-snap: a strip of images with overflow-x that
 * "snaps" to each slide. Phone swipe, trackpad and keyboard all work
 * without a JS library. JS is only needed for the arrows and dots (which slide is visible now).
 * 
 * The carousel sits above the card's "stretched" link (z-10), so each slide is
 * itself a link to the product (tabIndex=-1: keyboard users get a single link — the one on the name).
 */
export function ProductGallery({
  images,
  name,
  href,
  preload,
}: {
  images: WpImage[];
  name: string;
  href: string;
  preload?: boolean;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);

  const goTo = (i: number) => {
    const track = trackRef.current;
    if (!track) return;
    const next = (i + images.length) % images.length; // по кругу: после последней — первая / wrap around: after the last comes the first
    track.scrollTo({ left: next * track.clientWidth, behavior: "smooth" });
  };

  return (
    <div className="group/gallery relative z-10 aspect-square overflow-hidden bg-muted">
      <div
        ref={trackRef}
        // Текущий слайд считаем по прокрутке — так точки верны и после свайпа пальцем.
        // We compute the current slide from the scroll position — so the dots stay correct after a finger swipe.
        onScroll={(e) =>
          setIndex(
            Math.round(
              e.currentTarget.scrollLeft / e.currentTarget.clientWidth,
            ),
          )
        }
        className="flex size-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {images.map((img, i) => (
          <Link
            key={img.url}
            href={href}
            tabIndex={-1}
            aria-hidden={i !== index}
            className="relative size-full shrink-0 snap-start"
          >
            <LoadingImage
              src={img.url}
              alt={i === 0 ? img.alt || name : ""}
              fill
              sizes={SIZES}
              // Первую картинку грузим сразу, остальные — когда понадобятся (lazy по умолчанию).
              // Load the first image right away, the rest when needed (lazy by default).
              preload={preload && i === 0}
              className="object-cover"
            />
          </Link>
        ))}
      </div>

      {/* Стрелки — на десктопе при наведении, на тач-экранах их заменяет свайп. */}
      {/* Arrows — on hover on desktop; on touch screens swipe replaces them. */}
      <GalleryArrow side="left" onClick={() => goTo(index - 1)} />
      <GalleryArrow side="right" onClick={() => goTo(index + 1)} />

      {/* Точка маленькая, но кнопка вокруг — 24×24 (WCAG 2.5.8 «Target Size»): по ней легко попасть пальцем. */}
      {/* The dot is small, but the button around it is 24×24 (WCAG 2.5.8 "Target Size"): easy to hit with a finger. */}
      <div className="absolute inset-x-0 bottom-0 flex justify-center">
        {images.map((img, i) => (
          <button
            key={img.url}
            type="button"
            aria-label={`Image ${i + 1} of ${images.length}`}
            aria-current={i === index}
            onClick={() => goTo(i)}
            className="group/dot grid size-6 place-items-center"
          >
            <span
              className={cn(
                "h-1.5 rounded-full bg-white/60 shadow-sm transition-all group-hover/dot:bg-white",
                i === index ? "w-4 bg-white" : "w-1.5",
              )}
            />
          </button>
        ))}
      </div>
    </div>
  );
}

function GalleryArrow({
  side,
  onClick,
}: {
  side: "left" | "right";
  onClick: () => void;
}) {
  const Icon = side === "left" ? ChevronLeftIcon : ChevronRightIcon;
  return (
    <button
      type="button"
      aria-label={side === "left" ? "Previous image" : "Next image"}
      onClick={onClick}
      className={cn(
        "absolute top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full bg-background/80 shadow-md backdrop-blur",
        "opacity-0 transition-opacity group-hover/gallery:opacity-100 focus-visible:opacity-100 pointer-coarse:hidden",
        side === "left" ? "left-2" : "right-2",
      )}
    >
      <Icon className="size-4" />
    </button>
  );
}
