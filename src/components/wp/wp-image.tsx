import Image from "next/image";

import { cn } from "@/lib/utils";
import type { WpImage as WpImageData } from "@/lib/wp";

/**
 * Картинка из медиатеки WP через next/image.
 * Next скачает оригинал с WP, сожмёт под нужную ширину экрана, отдаст WebP/AVIF
 * и закэширует — аналог srcset + плагинов оптимизации картинок в WP.
 *
 * fit="cover" (по умолчанию) — рамка 16:9, картинка заполняет её с обрезкой (object-cover).
 *   Для карточек: ровная сетка и нет сдвига вёрстки (CLS).
 * fit="natural" — собственные пропорции картинки (вертикальная остаётся вертикальной),
 *   высота ограничена 75% экрана. Для single post / page.
 * sizes — подсказка браузеру, какую ширину выбрать из srcset.
 *
 * An image from the WP media library via next/image.
 * Next downloads the original from WP, resizes it for the screen width, serves WebP/AVIF
 * and caches it — the equivalent of srcset + image optimization plugins in WP.
 *
 * fit="cover" (default) — a 16:9 frame, the image fills it with cropping (object-cover).
 *   For cards: an even grid and no layout shift (CLS).
 * fit="natural" — the image's own proportions (a portrait stays portrait),
 *   height capped at 75% of the screen. For single post / page.
 * sizes — a hint to the browser which width to pick from srcset.
 */
export function WpImage({
  image,
  sizes,
  preload = false,
  fit = "cover",
  className,
  imgClassName,
}: {
  image: WpImageData;
  sizes: string;
  /** true для главной картинки экрана (LCP). В Next 16 — вместо устаревшего priority. / true for the main above-the-fold image (LCP). In Next 16 it replaces the deprecated priority. */
  preload?: boolean;
  fit?: "cover" | "natural";
  className?: string;
  /** Классы самого <img> — например, для зума при наведении на карточку. / Classes for the <img> itself — e.g. for zoom on card hover. */
  imgClassName?: string;
}) {
  if (fit === "natural") {
    // Размеры известны → берём из них только ПРОПОРЦИИ (браузер заранее резервирует место, нет CLS).
    // Сами числа в метаданных WP бывают неточными (у демо-картинки 112×217 при оригинале 300×580),
    // поэтому ширину задаёт колонка (w-full), а высота ограничена 75% экрана + object-contain.
    // Dimensions are known → we take only the PROPORTIONS from them (the browser reserves space up front, no CLS).
    // The numbers in WP metadata can be inaccurate (the demo image says 112×217 while the original is 300×580),
    // so the column sets the width (w-full), and the height is capped at 75% of the screen + object-contain.
    if (image.width && image.height) {
      return (
        <div className={cn("flex justify-center overflow-hidden rounded-lg bg-muted", className)}>
          <Image
            src={image.url}
            alt={image.alt}
            width={image.width}
            height={image.height}
            sizes={sizes}
            preload={preload}
            className={cn("h-auto max-h-[75vh] w-full object-contain", imgClassName)}
          />
        </div>
      );
    }
    // Размеров нет (у части медиа WP пустой media_details): рамка фиксированной высоты,
    // картинка вписана целиком (object-contain) — вертикальная не обрезается, место зарезервировано.
    // No dimensions (some WP media have empty media_details): a fixed-height frame,
    // the image fits entirely (object-contain) — a portrait isn't cropped, space is reserved.
    return (
      <div className={cn("relative h-[min(70vh,32rem)] overflow-hidden rounded-lg bg-muted", className)}>
        <Image
          src={image.url}
          alt={image.alt}
          fill
          sizes={sizes}
          preload={preload}
          className={cn("object-contain", imgClassName)}
        />
      </div>
    );
  }

  return (
    <div className={cn("relative aspect-video overflow-hidden bg-muted", className)}>
      <Image
        src={image.url}
        alt={image.alt}
        fill
        sizes={sizes}
        preload={preload}
        className={cn("object-cover", imgClassName)}
      />
    </div>
  );
}
