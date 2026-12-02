import Link from "next/link";

import type { MenuItem } from "@/lib/wp/types";

/**
 * Возвращает элемент-«оболочку» для пункта меню.
 * Внутренние ссылки — через next/link (клиентская навигация без перезагрузки + prefetch),
 * внешние — обычный <a>.
 *
 * Используется с пропом `render` у компонентов Base UI:
 *   <NavigationMenuLink render={menuLinkElement(item)}>Текст</NavigationMenuLink>
 * Base UI «вливает» свои классы и обработчики в переданный элемент —
 * это аналог `asChild` из Radix-версии shadcn.
 *
 * Returns the "wrapper" element for a menu item.
 * Internal links go through next/link (client-side navigation without reload + prefetch),
 * external ones are a plain <a>.
 *
 * Used with the `render` prop of Base UI components:
 *   <NavigationMenuLink render={menuLinkElement(item)}>Text</NavigationMenuLink>
 * Base UI "merges" its classes and handlers into the passed element —
 * the equivalent of `asChild` in the Radix version of shadcn.
 */
export function menuLinkElement(item: MenuItem) {
  if (item.external) {
    return <a href={item.href} target={item.target ?? "_blank"} rel="noopener noreferrer" />;
  }
  // prefetch={true}: заранее грузим не только каркас, но и контент страницы (из кэша CDN) — клик открывает мгновенно.
  // prefetch={true}: prefetch not just the shell but the page content too (from the CDN cache) — a click opens instantly.
  return <Link href={item.href} prefetch={true} />;
}
