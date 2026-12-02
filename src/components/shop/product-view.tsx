// Стили разметки WooCommerce (price_html) — как и в каталоге, только на страницах магазина.
// WooCommerce markup styles (price_html) — as in the catalog, only on shop pages.
import "@/styles/woocommerce.css";

import Image from "next/image";
import Link from "next/link";

import { JsonLd } from "@/components/seo/json-ld";
import { Breadcrumbs, parseCrumbs, type Crumb } from "@/components/seo/yoast-breadcrumbs";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { WpContent } from "@/components/wp/wp-content";
import { getProductCategories, getProductReviews, getRelatedProducts } from "@/lib/woo";
import type { ProductCategory, ProductDetail, ProductReviewFull } from "@/lib/woo/types";
import { SITE_URL, getComments, getPage, getDateFormatter } from "@/lib/wp";

import { ProductCard } from "./product-card";
import { ProductMain } from "./product-main";
import { ReviewForm } from "./review-form";
import { GroupedAddToCart } from "./grouped-add-to-cart";
import { StarRating } from "./star-rating";

// «1 отзыв, 3 отзыва, 5 отзывов» — правила склонения русского языка знает Intl.PluralRules.
// "1 review, 3 reviews" — Intl.PluralRules knows the plural rules of each language
// (English has only "one" and "other"; Russian also has "few" and "many").
const plural = new Intl.PluralRules("en-US");
const REVIEW_WORD: Partial<Record<Intl.LDMLPluralRule, string>> = {
  one: "review",
  other: "reviews",
};

/**
 * Страница товара — аналог single-product.php / content-single-product.php:
 * галерея + покупка (ProductMain), вкладки (описание / детали / отзывы), похожие товары.
 *
 * Product page — like single-product.php / content-single-product.php:
 * gallery + purchase box (ProductMain), tabs (description / details / reviews), related products.
 * async-компонент — серверный: можно прямо await-ить данные, как запрос в PHP-шаблоне.
 * An async component is a server component: we can await data directly, like a query in a PHP template.
 */
export async function ProductView({ product: p }: { product: ProductDetail }) {
  // Отзывы и похожие товары не зависят друг от друга — параллельно.
  // thread — настройки обсуждения товара из плагина dk-headless: открыты ли отзывы, обязательны ли звёзды.
  // Reviews and related products don't depend on each other — fetch in parallel.
  // thread — the product's discussion settings from the dk-headless plugin: are reviews open, are stars required.
  const [reviews, related, thread, shopPage, categories] = await Promise.all([
    getProductReviews(p.id),
    getRelatedProducts(p.id),
    getComments(p.id),
    getPage({ path: "shop" }),
    getProductCategories(),
  ]);
  const crumbs = productCrumbs(p, shopPage.data?.title ?? "Shop", categories.data);
  const discussion = thread.data;
  const details = [
    ...p.attributes.map((a) => ({
      label: a.name,
      value: a.options.map((o) => o.name).join(", "),
    })),
    ...(p.weight ? [{ label: "Weight", value: p.weight }] : []),
    ...(p.dimensions ? [{ label: "Dimensions", value: p.dimensions }] : []),
  ];

  // grid-cols-1 = minmax(0,1fr): без него колонка грида растягивается по самому широкому ребёнку
  // (галерея, таблица) и на узком экране появляется горизонтальная прокрутка.
  // grid-cols-1 = minmax(0,1fr): without it the grid column grows to its widest child
  // (gallery, table) and a narrow screen gets a horizontal scroll.
  return (
    <div className="container mx-auto grid grid-cols-1 gap-12 px-4 py-8">
      {/* Схема Yoast, но с нашей цепочкой крошек — Google видит то же, что посетитель. */}
      {/* Yoast schema, but with our breadcrumb chain — Google sees the same as the visitor. */}
      <JsonLd json={withBreadcrumbs(p.seo.schema, crumbs)} />
      <JsonLd json={JSON.stringify(productSchema(p, reviews.data))} />

      <div className="grid grid-cols-1 gap-6">
        <Breadcrumbs crumbs={crumbs} />
        <ProductMain
          product={p}
          header={
            <div className="grid gap-2">
              {p.categories.length > 0 && (
                <ul className="flex flex-wrap gap-x-3 text-sm text-muted-foreground">
                  {p.categories.map((c) => (
                    <li key={c.id}>
                      <Link
                        href={`/shop?product_cat=${c.slug}`}
                        className="hover:text-foreground hover:underline"
                      >
                        {c.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
                {p.name}
              </h1>
              {p.reviewCount > 0 && (
                <a
                  href="#reviews"
                  className="flex items-center gap-2 text-sm text-muted-foreground hover:underline"
                >
                  <StarRating rating={p.rating} />
                  {p.reviewCount}{" "}
                  {REVIEW_WORD[plural.select(p.reviewCount)] ?? "reviews"}
                </a>
              )}
            </div>
          }
          summary={
            <>
              {p.shortDescription && (
                <WpContent
                  html={p.shortDescription}
                  className="text-muted-foreground"
                />
              )}
              {p.groupedProducts.length > 0 && (
                <GroupedAddToCart products={p.groupedProducts} />
              )}
            </>
          }
          footer={
            p.tags.length > 0 && (
              <p className="text-sm">
                <span className="text-muted-foreground">Tags: </span>
                {p.tags.map((t, i) => (
                  <span key={t.id}>
                    {i > 0 && ", "}
                    <Link
                      href={`/shop?product_tag=${t.slug}`}
                      className="hover:underline"
                    >
                      {t.name}
                    </Link>
                  </span>
                ))}
              </p>
            )
          }
        />
      </div>

      {/* Вкладки — woocommerce_output_product_data_tabs. Пустые не показываем, как WooCommerce.
          keepMounted: неактивные вкладки тоже в HTML (скрыты) — описание и отзывы видят поисковики. */}
      {/* Tabs — woocommerce_output_product_data_tabs. Empty ones are hidden, like in WooCommerce.
          keepMounted: inactive tabs are in the HTML too (hidden) — search engines see the description and reviews. */}
      <Tabs
        id="reviews"
        defaultValue={p.description ? "description" : "details"}
        className="scroll-mt-24"
      >
        {/* На узком телефоне вкладки не помещаются в строку — листаются вбок внутри полосы, страница не уезжает. */}
        {/* On a narrow phone the tabs don't fit in a row — they scroll sideways inside the bar, the page stays put. */}
        <TabsList className="max-w-full justify-start overflow-x-auto">
          {p.description && (
            <TabsTrigger value="description">Description</TabsTrigger>
          )}
          {details.length > 0 && (
            <TabsTrigger value="details">Additional information</TabsTrigger>
          )}
          <TabsTrigger value="reviews">
            Reviews ({reviews.data.length})
          </TabsTrigger>
        </TabsList>
        {p.description && (
          <TabsContent keepMounted value="description" className="pt-4">
            <WpContent html={p.description} className="max-w-prose" />
          </TabsContent>
        )}
        {details.length > 0 && (
          <TabsContent keepMounted value="details" className="pt-4">
            {/* «Дополнительная информация» (wc_display_product_attributes). */}
            {/* "Additional information" (wc_display_product_attributes). */}
            <table className="w-full max-w-xl text-sm">
              <tbody>
                {details.map((d) => (
                  <tr key={d.label} className="border-b last:border-0">
                    <th
                      scope="row"
                      className="w-1/3 py-2.5 pr-4 text-left font-medium"
                    >
                      {d.label}
                    </th>
                    <td className="py-2.5 text-muted-foreground">{d.value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TabsContent>
        )}
        <TabsContent keepMounted value="reviews" className="pt-4">
          <div className="grid gap-8">
            <Reviews reviews={reviews.data} />
            {discussion?.open &&
              (discussion.settings.reviewVerifiedOnly ? (
                // «Только подтверждённые покупатели» — гость таким быть не может (входа на фронте нет).
                // "Verified owners only" — a guest can't be one (there's no login on the frontend).
                <p className="text-sm text-muted-foreground">
                  Only logged in customers who have purchased this product may
                  leave a review.
                </p>
              ) : (
                <ReviewForm productId={p.id} settings={discussion.settings} />
              ))}
          </div>
        </TabsContent>
      </Tabs>

      {related.data.length > 0 && (
        // woocommerce_output_related_products
        <section aria-labelledby="related-title" className="grid gap-6">
          <h2
            id="related-title"
            className="text-2xl font-semibold tracking-tight"
          >
            Related products
          </h2>
          <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {related.data.map((r) => (
              <li key={r.id} className="grid">
                <ProductCard product={r} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

async function Reviews({ reviews }: { reviews: ProductReviewFull[] }) {
  // Формат даты/времени, часовой пояс и язык — из «Настройки → Общие» WP. / From WP Settings → General.
  const dates = await getDateFormatter();
  if (reviews.length === 0) {
    return <p className="text-muted-foreground">There are no reviews yet.</p>;
  }
  return (
    <ol className="grid max-w-2xl gap-6">
      {reviews.map((r) => (
        <li key={r.id} className="flex gap-3">
          {r.avatar && (
            <Image
              src={r.avatar}
              alt=""
              width={40}
              height={40}
              unoptimized
              className="size-10 shrink-0 rounded-full"
            />
          )}
          <div className="grid gap-1">
            <div className="flex flex-wrap items-center gap-x-2 text-sm">
              <span className="font-semibold">{r.reviewer}</span>
              {r.verified && (
                <span className="text-xs text-emerald-600 dark:text-emerald-400">
                  ✓ verified owner
                </span>
              )}
              <time dateTime={r.date} className="text-muted-foreground">
                {dates.date(r.date)}
              </time>
            </div>
            <StarRating rating={r.rating} />
            <WpContent html={r.html} className="text-sm" />
          </div>
        </li>
      ))}
    </ol>
  );
}

/**
 * Разметка schema.org Product — то, что WooCommerce выводит в wp_footer (WC_Structured_Data).
 * Нужна для «товарного» сниппета в Google: цена, наличие, рейтинг.
 * У Yoast без платного WooCommerce SEO её нет, поэтому собираем сами.
 *
 * schema.org Product markup — what WooCommerce outputs in wp_footer (WC_Structured_Data).
 * Needed for the "product" rich snippet in Google: price, availability, rating.
 * Yoast without the paid WooCommerce SEO add-on doesn't have it, so we build it ourselves.
 */
function productSchema(p: ProductDetail, reviews: ProductReviewFull[]) {
  const major = (minor: number) =>
    (minor / 10 ** p.currencyMinorUnit).toFixed(p.currencyMinorUnit);
  const prices = p.variations.length
    ? p.variations.map((v) => v.price)
    : [p.price];
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  const availability = `https://schema.org/${p.inStock ? "InStock" : "OutOfStock"}`;
  const url = `${SITE_URL}${p.href}`;

  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name,
    url,
    sku: p.sku || undefined,
    image: p.images.map((i) => i.url),
    description: p.shortDescription.replace(/<[^>]*>/g, "").trim() || undefined,
    category: p.categories[0]?.name,
    // Диапазон цен (вариации) — AggregateOffer, одна цена — Offer.
    // A price range (variations) — AggregateOffer, a single price — Offer.
    offers:
      low !== high
        ? {
            "@type": "AggregateOffer",
            lowPrice: major(low),
            highPrice: major(high),
            priceCurrency: p.currencyCode,
            availability,
            url,
          }
        : {
            "@type": "Offer",
            price: major(low),
            priceCurrency: p.currencyCode,
            availability,
            url,
          },
    ...(reviews.length > 0 && {
      aggregateRating: {
        "@type": "AggregateRating",
        ratingValue: p.rating,
        reviewCount: p.reviewCount,
      },
    }),
  };
}

/**
 * Крошки товара как у WooCommerce (woocommerce_breadcrumb):
 * Главная › Магазин › Родительская категория › Категория › Товар.
 * Yoast без платного WooCommerce SEO строит для товаров только «Главная › Товар».
 *
 * Product breadcrumbs like WooCommerce's (woocommerce_breadcrumb):
 * Home › Shop › Parent category › Category › Product.
 * Yoast without the paid WooCommerce SEO add-on builds only "Home › Product" for products.
 */
function productCrumbs(p: ProductDetail, shopTitle: string, categories: ProductCategory[]): Crumb[] {
  const home = parseCrumbs(p.seo.schema)[0] ?? { name: "Home", href: "/" };
  // Цепочка категорий: от основной (первой) вверх по родителям, потом разворачиваем.
  // Category chain: from the primary (first) one up through the parents, then reverse.
  const chain: ProductCategory[] = [];
  let current = categories.find((c) => c.id === p.categories[0]?.id);
  while (current && chain.length < 10) {
    chain.unshift(current);
    const parentId = current.parentId;
    current = parentId ? categories.find((c) => c.id === parentId) : undefined;
  }
  return [
    home,
    { name: shopTitle, href: "/shop" },
    ...chain.map((c) => ({ name: c.name, href: `/shop?product_cat=${c.slug}` })),
    { name: p.name, href: null },
  ];
}

/**
 * Подменить в schema-графе Yoast узел BreadcrumbList на нашу цепочку.
 *
 * Replace the BreadcrumbList node in Yoast's schema graph with our chain.
 */
function withBreadcrumbs(schema: string | null, crumbs: Crumb[]): string | null {
  if (!schema) return null;
  try {
    const data = JSON.parse(schema) as { "@graph"?: Record<string, unknown>[] };
    const list = data["@graph"]?.find((n) => n["@type"] === "BreadcrumbList");
    if (list) {
      list.itemListElement = crumbs.map((c, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: c.name,
        ...(c.href && { item: `${SITE_URL}${c.href === "/" ? "/" : c.href}` }),
      }));
    }
    return JSON.stringify(data);
  } catch {
    return schema;
  }
}
