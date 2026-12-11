import { Suspense } from "react";
import { SearchIcon, UserIcon } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";

import { MENUS } from "@/config/menus";
import { getMenu, getSiteSettings } from "@/lib/wp";

import { DesktopNav } from "./desktop-nav";
import { MobileNav } from "./mobile-nav";
import { HeaderSearch } from "./header-search";
import { CartIcon, CartLink } from "./cart-link";
import { ThemeToggle } from "./theme-toggle";

/**
 * Серверный компонент (по умолчанию в App Router все компоненты серверные).
 * Может быть async и ходить за данными прямо в теле — как PHP-шаблон в WP.
 * В браузер уходит только готовый HTML + JS клиентских DesktopNav/MobileNav.
 *
 * Server component (in the App Router all components are server ones by default).
 * It can be async and fetch data right in its body — like a PHP template in WP.
 * Only ready HTML + JS of the client DesktopNav/MobileNav is sent to the browser.
 */
export async function SiteHeader() {
  // Promise.all — три запроса параллельно, а не по очереди.
  // Каждый вернёт WpResult: даже при ошибке в .data лежит безопасный fallback.
  // Об ошибках хедер не заботится — их показывает <SiteDataStatus /> в layout.
  // Какие локации меню где — в src/config/menus.ts.
  // Promise.all — three requests in parallel, not one after another.
  // Each returns a WpResult: even on error, .data holds a safe fallback.
  // The header doesn't care about errors — <SiteDataStatus /> in the layout shows them.
  // Which menu location goes where — see src/config/menus.ts.
  const [settings, mainMenu, ownMobileMenu] = await Promise.all([
    getSiteSettings(),
    getMenu(MENUS.header),
    MENUS.mobile ? getMenu(MENUS.mobile) : null,
  ]);
  // Нет отдельного мобильного меню (или оно пустое) — на телефоне показываем меню шапки.
  // No separate mobile menu (or it's empty) — show the header menu on phones.
  const mobileMenu = ownMobileMenu?.data.length ? ownMobileMenu : mainMenu;

  const { title, description } = settings.data;

  return (
    <header className="sticky top-0 [.has-admin-bar_&]:top-8 z-40 border-b bg-background/80 backdrop-blur">
      <div className="container mx-auto flex h-14 items-center gap-2 px-4">
        {mobileMenu.data.length > 0 && (
          <div className="md:hidden">
            <MobileNav items={mobileMenu.data} siteTitle={title} />
          </div>
        )}

        {/* Вместо логотипа — название и tagline из «Настройки → Общие». */}
        {/* Instead of a logo — the title and tagline from "Settings → General". */}
        <Link prefetch={true} href="/" className="flex min-w-0 flex-col leading-tight">
          <span className="truncate font-semibold tracking-tight">{title}</span>
          {description && (
            // На узких экранах прячем tagline, чтобы шапка не распухала.
            // Hide the tagline on narrow screens so the header doesn't bloat.
            <span className="hidden truncate text-xs text-muted-foreground sm:block">
              {description}
            </span>
          )}
        </Link>

        <div className="ml-auto flex items-center gap-1">
          <div className="hidden md:block">
            <DesktopNav items={mainMenu.data} />
          </div>
          {/* Поиск: на десктопе — поле, на узких экранах — иконка-ссылка на /search. */}
          {/* Search: a field on desktop, an icon link to /search on narrow screens. */}
          <HeaderSearch className="hidden w-56 lg:block" />
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            aria-label="Search"
            nativeButton={false}
            render={<Link href="/search" />}
          >
            <SearchIcon />
          </Button>
          {/* «Мой аккаунт» — вход/регистрация или личный кабинет. */}
          {/* "My account" — log in/register or the customer dashboard. */}
          <Button
            variant="ghost"
            size="icon"
            aria-label="My account"
            nativeButton={false}
            render={<Link href="/my-account" />}
          >
            <UserIcon />
          </Button>
          {/* Счётчик корзины зависит от cookie посетителя — динамический «островок» в статической шапке. */}
          {/* The cart counter depends on the visitor's cookie — a dynamic "island" in a static header. */}
          <Suspense fallback={<CartIcon count={0} />}>
            <CartLink />
          </Suspense>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
