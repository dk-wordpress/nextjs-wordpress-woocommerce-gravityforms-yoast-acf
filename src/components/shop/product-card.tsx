import { ExternalLinkIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import type { ProductSummary } from "@/lib/woo/types";

import { AddToCartButton } from "./add-to-cart-button";
import { ProductGallery } from "./product-gallery";
import { StarRating } from "./star-rating";

/**
 * Карточка товара — аналог content-product.php:
 * картинка (или карусель, если есть галерея), плашки «Распродажа» / «Нет в наличии»,
 * категория, название, рейтинг, цена, кнопка по типу товара.
 * Как и в блоге, вся карточка кликабельна через «растянутую» ссылку на названии,
 * а кнопка и ссылки категорий подняты над ней (relative z-10).
 *
 * Product card — like content-product.php:
 * image (or a carousel if there's a gallery), "Sale!" / "Out of stock" badges,
 * category, name, rating, price, a button depending on the product type.
 * As in the blog, the whole card is clickable via a "stretched" link on the name,
 * while the button and category links are raised above it (relative z-10).
 */
export function ProductCard({
  product: p,
  preload,
}: {
  product: ProductSummary;
  preload?: boolean;
}) {
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-xl border bg-card shadow-xs transition duration-300 hover:-translate-y-1 hover:shadow-xl focus-within:ring-2 focus-within:ring-ring">
      <div className="relative">
        {p.images.length > 1 ? (
          // Есть галерея — карусель (свайп, стрелки, точки).
          // Has a gallery — a carousel (swipe, arrows, dots).
          <ProductGallery
            images={p.images}
            name={p.name}
            href={p.href}
            preload={preload}
          />
        ) : (
          <div className="relative aspect-square overflow-hidden bg-muted">
            {p.image && (
              <Image
                src={p.image.url}
                alt={p.image.alt || p.name}
                fill
                // 3 колонки на десктопе (минус сайдбар), 2 — на планшете.
                // 3 columns on desktop (minus the sidebar), 2 on tablet.
                sizes="(min-width: 1280px) 25vw, (min-width: 640px) 45vw, 100vw"
                preload={preload}
                className="object-cover transition duration-500 group-hover:scale-105"
              />
            )}
          </div>
        )}
        <div className="pointer-events-none absolute top-3 left-3 z-20 flex flex-col items-start gap-1.5">
          {p.onSale && (
            <span className="rounded-full bg-red-700 px-2.5 py-0.5 text-xs font-semibold text-white">
              Sale!
            </span>
          )}
          {!p.inStock && (
            <span className="rounded-full bg-background/90 px-2.5 py-0.5 text-xs font-medium">
              Out of stock
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-2 p-4">
        {p.categories.length > 0 && (
          <ul
            aria-label="Categories"
            className="relative z-10 flex flex-wrap gap-x-2 text-xs text-muted-foreground"
          >
            {p.categories.map((c) => (
              <li key={c.id}>
                {/* Архивы категорий сделаем позже — пока фильтр каталога по категории. */}
                {/* Category archives come later — for now, a catalog filter by category. */}
                <Link
                  href={`/shop?product_cat=${encodeURIComponent(c.slug)}`}
                  className="hover:text-foreground hover:underline"
                >
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        )}
        <h2 className="font-semibold leading-snug">
          <Link
            href={p.href}
            prefetch={true}
            className="outline-none after:absolute after:inset-0 after:content-['']"
          >
            {p.name}
          </Link>
        </h2>
        {p.rating > 0 && (
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <StarRating rating={p.rating} />
            <span>({p.reviewCount})</span>
          </div>
        )}
        {/* price_html — готовая цена WooCommerce: формат валюты, скидка <del>/<ins>, диапазон. */}
        {/* price_html — WooCommerce's ready-made price: currency format, sale <del>/<ins>, range. */}
        <div
          className="woo-price mt-auto pt-1 text-base"
          dangerouslySetInnerHTML={{ __html: p.priceHtml }}
        />
        {p.type === "simple" && p.inStock ? (
          // Простой товар в наличии — добавляем сразу из карточки (Server Action).
          // A simple in-stock product — add it right from the card (Server Action).
          <AddToCartButton productId={p.id} name={p.name} className="mt-1" />
        ) : (
          // Текст кнопки задаёт владелец магазина («Buy on the WordPress swag store!») — он может быть длинным.
          // У Button из shadcn whitespace-nowrap + фиксированная h-8, поэтому разрешаем перенос и рост по высоте.
          // The shop owner sets the button text and it can be long. shadcn's Button has whitespace-nowrap + a fixed h-8,
          // so let it wrap and grow in height.
          <Button
            variant="cta"
            className="relative z-10 mt-1 h-auto min-h-8 w-full whitespace-normal py-1.5 text-center leading-snug"
            nativeButton={false}
            render={
              p.button.external ? (
                // Партнёрский товар: чужой сайт, sponsored — как требует Google для платных ссылок.
                // External/affiliate product: another site, sponsored — as Google requires for paid links.
                <a
                  href={p.button.href}
                  target="_blank"
                  rel="nofollow noopener sponsored"
                />
              ) : (
                <Link href={p.button.href} />
              )
            }
          >
            {p.button.external && <ExternalLinkIcon />}
            {p.button.text}
          </Button>
        )}
      </div>
    </article>
  );
}
