import Link from "next/link";
import { Fragment } from "react";

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { decodeEntities } from "@/lib/wp/utils";
import { SITE_URL } from "@/lib/wp";

export interface Crumb {
  name: string;
  /** Путь на фронте; у последнего (текущего) элемента — null. / Frontend path; null for the last (current) item. */
  href: string | null;
}

interface SchemaListItem {
  "@type"?: string;
  position?: number;
  name?: string;
  item?: string | { "@id"?: string };
}

/**
 * Крошки из schema-графа Yoast (узел BreadcrumbList) — аналог yoast_breadcrumb().
 * Yoast строит этот граф по тем же настройкам, что и видимые крошки
 * (SEO → Settings → Breadcrumbs), а нам он уже приходит в seo.schema и в REST, и в GraphQL.
 * Плюс: то, что видит посетитель, совпадает с тем, что видит Google.
 *
 * Breadcrumbs from the Yoast schema graph (the BreadcrumbList node) — the equivalent of yoast_breadcrumb().
 * Yoast builds this graph from the same settings as the visible breadcrumbs
 * (SEO → Settings → Breadcrumbs), and it already arrives in seo.schema via both REST and GraphQL.
 * Bonus: what the visitor sees matches what Google sees.
 */
export function parseCrumbs(schema: string | null): Crumb[] {
  if (!schema) return [];
  try {
    const data = JSON.parse(schema) as { "@graph"?: { "@type"?: string; itemListElement?: SchemaListItem[] }[] };
    const list = data["@graph"]?.find((node) => node["@type"] === "BreadcrumbList");
    return (list?.itemListElement ?? [])
      .toSorted((a, b) => (a.position ?? 0) - (b.position ?? 0))
      .map((item) => {
        const url = typeof item.item === "string" ? item.item : item.item?.["@id"];
        return {
          name: decodeEntities(item.name ?? ""),
          // Домен WP в schema уже заменён на SITE_URL — оставляем только путь.
          // The WP domain in the schema is already replaced with SITE_URL — keep only the path.
          href: url ? url.replace(SITE_URL, "").replace(/\/$/, "") || "/" : null,
        };
      });
  } catch {
    return []; // битый JSON — просто без крошек / broken JSON — just no breadcrumbs
  }
}

export function YoastBreadcrumbs({ schema, className }: { schema: string | null; className?: string }) {
  return <Breadcrumbs crumbs={parseCrumbs(schema)} className={className} />;
}

/**
 * Хлебные крошки из готового списка — общая разметка (Yoast, товары WooCommerce).
 *
 * Breadcrumbs from a ready list — shared markup (Yoast, WooCommerce products).
 */
export function Breadcrumbs({ crumbs, className }: { crumbs: Crumb[]; className?: string }) {
  // Одна «Главная» — показывать нечего (так же ведёт себя Yoast на главной).
  // Just "Home" — nothing to show (Yoast behaves the same on the home page).
  if (crumbs.length < 2) return null;

  return (
    <Breadcrumb className={className}>
      <BreadcrumbList>
        {crumbs.map((crumb, i) => (
          // Fragment с key — чтобы вернуть два соседних элемента из map без лишней обёртки.
          // Fragment with a key — to return two sibling elements from map without an extra wrapper.
          <Fragment key={i}>
            {i > 0 && <BreadcrumbSeparator />}
            <BreadcrumbItem>
              {crumb.href && i < crumbs.length - 1 ? (
                <BreadcrumbLink render={<Link prefetch={true} href={crumb.href} />}>{crumb.name}</BreadcrumbLink>
              ) : (
                // aria-current="page" ставит сам BreadcrumbPage.
                // BreadcrumbPage sets aria-current="page" itself.
                <BreadcrumbPage className="line-clamp-1">{crumb.name}</BreadcrumbPage>
              )}
            </BreadcrumbItem>
          </Fragment>
        ))}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
