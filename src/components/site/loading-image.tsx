"use client";

import { LoaderCircleIcon } from "lucide-react";
import Image, { type ImageProps } from "next/image";
import { useCallback, useState } from "react";

import { cn } from "@/lib/utils";

/**
 * next/image + состояние загрузки: пока картинка грузится — спиннер поверх
 * мягкого «скелетона», после onLoad картинка плавно проявляется.
 * Только для fill-картинок (контейнер задаёт размер). Для новой картинки родитель
 * даёт новый key — компонент пересоздаётся с loaded = false.
 *
 * Картинка из кэша браузера может загрузиться ДО гидрации — тогда onLoad уже не придёт
 * (проверка img.complete внутри next/image срабатывает не всегда). Поэтому при монтировании
 * сами смотрим img.complete через ref-колбэк.
 *
 * next/image + a loading state: while the image loads — a spinner over
 * a soft "skeleton"; after onLoad the image fades in.
 * Only for fill images (the container sets the size). For a new image the parent
 * passes a new key — the component is re-created with loaded = false.
 *
 * An image from the browser cache may finish loading BEFORE hydration — then onLoad never comes
 * (the img.complete check inside next/image doesn't always fire). So on mount we check
 * img.complete ourselves via a ref callback.
 */
export function LoadingImage({ alt, className, onLoad, onError, ...props }: ImageProps & { fill: true }) {
  const [loaded, setLoaded] = useState(false);
  // Ref-колбэк вызывается, когда <img> появился в DOM: уже загружена → сразу показываем.
  // A ref callback runs when the <img> is attached to the DOM: already loaded → show it right away.
  const checkComplete = useCallback((img: HTMLImageElement | null) => {
    if (img?.complete && img.naturalWidth > 0) setLoaded(true);
  }, []);
  return (
    <>
      {!loaded && (
        <span aria-hidden className="absolute inset-0 grid place-items-center bg-muted">
          <LoaderCircleIcon className="size-6 animate-spin text-muted-foreground motion-reduce:animate-none" />
        </span>
      )}
      <Image
        {...props}
        alt={alt}
        ref={checkComplete}
        className={cn("transition-opacity duration-300", loaded ? "opacity-100" : "opacity-0", className)}
        onLoad={(e) => {
          setLoaded(true);
          onLoad?.(e);
        }}
        // Ошибка загрузки — тоже убираем спиннер, иначе он крутится вечно.
        // A load error — remove the spinner too, otherwise it spins forever.
        onError={(e) => {
          setLoaded(true);
          onError?.(e);
        }}
      />
    </>
  );
}
