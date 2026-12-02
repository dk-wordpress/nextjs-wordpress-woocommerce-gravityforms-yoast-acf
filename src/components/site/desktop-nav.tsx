"use client";
// Клиентский компонент: выпадающие меню реагируют на hover/клавиатуру — это JS в браузере.
// Данные сюда приходят готовыми через props от серверного SiteHeader.
// Обрати внимание: импортируем ТИП из "@/lib/wp/types", а не из "@/lib/wp" —
// там server-only, и его нельзя тянуть в клиентский бандл.
// Client component: dropdown menus react to hover/keyboard — that's JS in the browser.
// The data arrives ready-made via props from the server SiteHeader.
// Note: we import the TYPE from "@/lib/wp/types", not from "@/lib/wp" —
// that one is server-only and must not be pulled into the client bundle.

import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
  navigationMenuTriggerStyle,
} from "@/components/ui/navigation-menu";
import { cn } from "@/lib/utils";
import type { MenuItem } from "@/lib/wp/types";

import { menuLinkElement } from "./menu-link";

interface DesktopNavProps {
  items: MenuItem[];
}

export function DesktopNav({ items }: DesktopNavProps) {
  return (
    <NavigationMenu align="end">
      <NavigationMenuList>
        {items.map((item) => (
          <NavigationMenuItem key={item.id}>
            {item.children.length > 0 ? (
              <>
                <NavigationMenuTrigger>{item.label}</NavigationMenuTrigger>
                <NavigationMenuContent>
                  <SubmenuList items={item.children} />
                </NavigationMenuContent>
              </>
            ) : (
              <NavigationMenuLink
                render={menuLinkElement(item)}
                className={navigationMenuTriggerStyle()}
              >
                {item.label}
              </NavigationMenuLink>
            )}
          </NavigationMenuItem>
        ))}
      </NavigationMenuList>
    </NavigationMenu>
  );
}

/**
 * Рекурсивный компонент: рисует себя же для вложенных уровней.
 *
 * Recursive component: renders itself for nested levels.
 */
function SubmenuList({ items, depth = 0 }: { items: MenuItem[]; depth?: number }) {
  return (
    <ul className={cn("grid gap-0.5", depth === 0 ? "w-64 p-1" : "ml-3 border-l pl-2")}>
      {items.map((item) => (
        <li key={item.id}>
          <NavigationMenuLink render={menuLinkElement(item)}>{item.label}</NavigationMenuLink>
          {item.children.length > 0 && <SubmenuList items={item.children} depth={depth + 1} />}
        </li>
      ))}
    </ul>
  );
}
