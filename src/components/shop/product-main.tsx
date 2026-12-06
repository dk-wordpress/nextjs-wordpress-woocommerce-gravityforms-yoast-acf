"use client";

import {
  ExternalLinkIcon,
  LoaderCircleIcon,
  MinusIcon,
  PlusIcon,
  ShoppingCartIcon,
} from "lucide-react";
import Image from "next/image";
import { LoadingImage } from "@/components/site/loading-image";
import Link from "next/link";
import { useState, useTransition, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { addToCart } from "@/lib/actions/cart";
import { cn } from "@/lib/utils";
import type { ProductDetail, ProductVariation } from "@/lib/woo/types";
import type { WpImage } from "@/lib/wp/types";

/**
 * Верх страницы товара: галерея слева, покупка справа — аналог
 * woocommerce_show_product_images + woocommerce_single_product_summary.
 *
 * Клиентский, потому что выбор вариации (цвет/лого) меняет сразу несколько мест:
 * фото в галерее, цену, артикул, наличие, доступность кнопки — как variation form в WooCommerce.
 * Всё серверное (заголовок, описание, мета) приходит слотами — их HTML готов на сервере.
 *
 * Top of the product page: gallery on the left, purchase box on the right — like
 * woocommerce_show_product_images + woocommerce_single_product_summary.
 * 
 * It's a client component because choosing a variation (color/logo) updates several places at once:
 * the gallery photo, price, SKU, stock, button availability — like WooCommerce's variation form.
 * Everything server-side (title, description, meta) arrives as slots — their HTML is ready on the server.
 * Слоты — это пропсы типа ReactNode: как do_action() в шаблоне, куда сервер «вставляет» готовый кусок.
 * Slots are ReactNode props: like a do_action() hook in a template where the server injects a ready-made piece.
 */
export function ProductMain({
  product: p,
  header,
  summary,
  footer,
}: {
  product: ProductDetail;
  /**
   * Категории, название, рейтинг.
   *
   * Categories, name, rating.
   */
  header: ReactNode;
  /**
   * Короткое описание и/или товары группы.
   *
   * Short description and/or grouped products.
   */
  summary: ReactNode;
  /**
   * Категории/метки под кнопкой.
   *
   * Categories/tags below the button.
   */
  footer: ReactNode;
}) {
  const variationAttrs = p.attributes.filter((a) => a.forVariations);
  // Выбранные значения: имя атрибута → slug. Пусто — ещё не выбрано.
  // Selected values: attribute name → slug. Empty — not chosen yet.
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [quantity, setQuantity] = useState(p.quantity.min);
  const [activeImage, setActiveImage] = useState(0);
  // Результат добавления: "added" — успех, строка — текст ошибки WooCommerce.
  // Add-to-cart result: "added" — success, a string — WooCommerce error text.
  const [cartResult, setCartResult] = useState<"added" | string | null>(null);
  const [isAdding, startAdding] = useTransition();
  // Сколько штук добавили — для текста как у wc_add_to_cart_message(). / How many were added — for the wc_add_to_cart_message() text.
  const [addedQty, setAddedQty] = useState(1);

  const allChosen = variationAttrs.every((a) => selected[a.name]);
  const variation = allChosen
    ? findVariation(p.variations, selected)
    : undefined;

  // У вариации своё фото — показываем его первым (как WooCommerce меняет главную картинку).
  // The variation has its own photo — show it first (like WooCommerce swaps the main image).
  const images: WpImage[] =
    variation?.image && !p.images.some((i) => i.url === variation.image!.url)
      ? [variation.image, ...p.images]
      : p.images;
  const variationIndex = variation?.image
    ? images.findIndex((i) => i.url === variation.image!.url)
    : -1;
  const shownIndex =
    variationIndex >= 0 && activeImage === 0
      ? variationIndex
      : Math.min(activeImage, images.length - 1);
  const shown = images[shownIndex];

  const isVariable = p.type === "variable";
  const inStock = variation ? variation.inStock : p.inStock;
  const canBuy =
    (p.type === "simple" || (isVariable && variation !== undefined)) && inStock;

  const choose = (name: string, slug: string) => {
    setSelected((s) => ({ ...s, [name]: s[name] === slug ? "" : slug }));
    setActiveImage(0);
    setCartResult(null);
  };

  return (
    <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:gap-12">
      {/* ── Галерея ── */}
      {/* ── Gallery ── */}
      <div className="grid content-start gap-3">
        <div className="relative aspect-square overflow-hidden rounded-xl border bg-muted">
          {shown && (
            <LoadingImage
              key={shown.url}
              src={shown.url}
              alt={shown.alt || p.name}
              fill
              sizes="(min-width: 768px) 50vw, 100vw"
              preload
              className="object-cover"
            />
          )}
          {p.onSale && (
            <span className="absolute top-4 left-4 rounded-full bg-red-700 px-3 py-1 text-sm font-semibold text-white">
              Sale!
            </span>
          )}
        </div>
        {images.length > 1 && (
          <ul className="grid grid-cols-5 gap-2" aria-label="Product images">
            {images.map((img, i) => (
              <li key={img.url}>
                <button
                  type="button"
                  onClick={() => setActiveImage(i)}
                  aria-label={`Image ${i + 1}`}
                  aria-current={i === shownIndex}
                  className={cn(
                    "relative block aspect-square w-full overflow-hidden rounded-md border-2 bg-muted transition",
                    i === shownIndex
                      ? "border-primary"
                      : "border-transparent opacity-70 hover:opacity-100",
                  )}
                >
                  <Image
                    src={img.url}
                    alt=""
                    fill
                    sizes="100px"
                    className="object-cover"
                  />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* ── Покупка ── */}
      {/* ── Purchase ── */}
      <div className="grid content-start gap-5">
        {header}

        {/* Цена: у выбранной вариации — её цена, иначе диапазон товара. */}
        {/* Price: the selected variation's price, otherwise the product's range. */}
        <div
          className="woo-price text-2xl"
          aria-live="polite"
          dangerouslySetInnerHTML={{
            __html: variation?.priceHtml ?? p.priceHtml,
          }}
        />

        {summary}

        {/* Выбор вариации — как <table class="variations"> WooCommerce. */}
        {/* Variation selection — like WooCommerce's <table class="variations">. */}
        {isVariable && (
          <div className="grid gap-4">
            {variationAttrs.map((attr) => (
              <fieldset key={attr.name} className="grid gap-2">
                <legend className="mb-2 text-sm font-medium">
                  {attr.name}
                  {selected[attr.name] && (
                    <span className="font-normal text-muted-foreground">
                      :{" "}
                      {
                        attr.options.find((o) => o.slug === selected[attr.name])
                          ?.name
                      }
                    </span>
                  )}
                </legend>
                <div className="flex flex-wrap gap-2">
                  {attr.options.map((opt) => {
                    const active = selected[attr.name] === opt.slug;
                    // Значение недоступно, если с уже выбранными другими атрибутами нет такой вариации.
                    // A value is unavailable if no variation exists with it and the other selected attributes.
                    const possible = p.variations.some((v) =>
                      matches(v, { ...selected, [attr.name]: opt.slug }, [
                        attr.name,
                        ...Object.keys(selected),
                      ]),
                    );
                    const isColor = attr.taxonomy === "pa_color";
                    return (
                      <button
                        key={opt.slug}
                        type="button"
                        onClick={() => choose(attr.name, opt.slug)}
                        disabled={!possible && !active}
                        aria-pressed={active}
                        className={cn(
                          "inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-sm transition",
                          active
                            ? "border-primary bg-primary text-primary-foreground"
                            : "hover:border-foreground/40",
                          "disabled:cursor-not-allowed disabled:line-through disabled:opacity-40",
                        )}
                      >
                        {isColor && (
                          <span
                            aria-hidden
                            className="size-3.5 rounded-full border border-black/10"
                            style={{ background: opt.slug }}
                          />
                        )}
                        {opt.name}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            ))}
            {Object.values(selected).some(Boolean) && (
              <button
                type="button"
                onClick={() => setSelected({})}
                className="justify-self-start text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              >
                Clear
              </button>
            )}
          </div>
        )}

        {/* Наличие: «Нет в наличии», «Осталось 3» — текст от WooCommerce. */}
        {/* Stock: "Out of stock", "Only 3 left" — text from WooCommerce. */}
        {(variation?.stockText || p.stockText || !inStock) && (
          <p
            className={cn(
              "text-sm font-medium",
              inStock
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-destructive",
            )}
          >
            {variation?.stockText || p.stockText || "Out of stock"}
          </p>
        )}

        {p.button.external ? (
          // Партнёрский товар — кнопка ведёт на чужой сайт (текст задаёт владелец магазина).
          // External product — the button leads to another site (the shop owner sets the text).
          <Button
            size="lg"
            variant="cta"
            // Длинный текст партнёрской кнопки переносится, а не вылезает за экран (320px).
            // A long affiliate button text wraps instead of overflowing the screen (320px).
            className="h-auto min-h-9 max-w-full justify-self-start whitespace-normal rounded-full py-2 text-center leading-snug"
            nativeButton={false}
            render={
              <a
                href={p.button.href}
                target="_blank"
                rel="nofollow noopener sponsored"
              />
            }
          >
            <ExternalLinkIcon />
            {p.button.text}
          </Button>
        ) : (
          // Простой товар не в наличии — формы покупки нет совсем, только «Out of stock» (как в WooCommerce).
          // A simple product out of stock — no purchase form at all, just "Out of stock" (like WooCommerce).
          p.type !== "grouped" &&
          !(p.type === "simple" && !p.inStock) && (
            <div className="grid gap-2">
              <div className="flex flex-wrap items-center gap-3">
                {/* Количество — шаг и границы из настроек товара (min/max/multiple_of). */}
                {/* Quantity — step and bounds from the product settings (min/max/multiple_of). */}
                <div className="flex h-11 items-center rounded-full border">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    onClick={() =>
                      setQuantity((q) =>
                        Math.max(p.quantity.min, q - p.quantity.step),
                      )
                    }
                    className="grid size-11 place-items-center rounded-full hover:bg-muted"
                  >
                    <MinusIcon className="size-4" />
                  </button>
                  <span
                    className="w-8 text-center tabular-nums"
                    aria-live="polite"
                    aria-label="Quantity"
                  >
                    {quantity}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    onClick={() =>
                      setQuantity((q) =>
                        Math.min(p.quantity.max, q + p.quantity.step),
                      )
                    }
                    className="grid size-11 place-items-center rounded-full hover:bg-muted"
                  >
                    <PlusIcon className="size-4" />
                  </button>
                </div>
                <Button
                  size="lg"
                  variant="cta"
                  className="h-11 rounded-full px-6"
                  disabled={!canBuy || isAdding}
                  onClick={() =>
                    startAdding(async () => {
                      // У вариации свой id — его и кладём в корзину (как variation_id в WooCommerce).
                      // A variation has its own id — that's what goes into the cart (like variation_id in WooCommerce).
                      const res = await addToCart(
                        variation?.id ?? p.id,
                        quantity,
                      );
                      setCartResult(res.ok ? "added" : res.message);
                      setAddedQty(quantity);
                    })
                  }
                >
                  {isAdding ? (
                    <LoaderCircleIcon className="animate-spin" />
                  ) : (
                    <ShoppingCartIcon />
                  )}
                  Add to cart
                </Button>
              </div>
              {isVariable && !variation && (
                <p className="text-sm text-muted-foreground">
                  Please select some product options before adding this product to your cart.
                </p>
              )}
              <div aria-live="polite" className="text-sm">
                {cartResult === "added" ? (
                  <p className="text-emerald-600 dark:text-emerald-400">
                    {/* Как wc_add_to_cart_message(): «“Belt” has been added…» / «2 × “Belt” have been added…» */}
                    {/* Like wc_add_to_cart_message(): "“Belt” has been added…" / "2 × “Belt” have been added…" */}
                    {addedQty > 1 ? `${addedQty} × “${p.name}” have` : `“${p.name}” has`} been added to your cart.{" "}
                    <Link
                      href="/cart"
                      className="font-medium underline underline-offset-4"
                    >
                      View cart →
                    </Link>
                  </p>
                ) : (
                  cartResult && <p className="text-destructive">{cartResult}</p>
                )}
              </div>
            </div>
          )
        )}

        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 border-t pt-5 text-sm">
          {(variation?.sku || p.sku) && (
            <>
              <dt className="text-muted-foreground">SKU</dt>
              <dd className="font-mono">{variation?.sku || p.sku}</dd>
            </>
          )}
        </dl>
        {footer}
      </div>
    </div>
  );
}

/**
 * Подходит ли вариация под выбор: "" у вариации — «любое значение». keys — какие атрибуты проверять.
 *
 * Does a variation match the selection: "" on a variation means "any value". keys — which attributes to check.
 */
function matches(
  v: ProductVariation,
  selected: Record<string, string>,
  keys: string[],
): boolean {
  return keys.every((k) => {
    const want = selected[k];
    const has = v.attributes[k] ?? "";
    return !want || has === "" || has === want;
  });
}

function findVariation(
  variations: ProductVariation[],
  selected: Record<string, string>,
) {
  return variations.find((v) => matches(v, selected, Object.keys(selected)));
}
