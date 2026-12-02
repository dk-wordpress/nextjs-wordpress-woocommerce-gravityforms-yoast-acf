"use client";

import { MoonIcon, SunIcon } from "lucide-react";
import { useTheme } from "next-themes";

import { Button } from "@/components/ui/button";

/**
 * На сервере тема неизвестна (она хранится в localStorage браузера),
 * поэтому НЕ рендерим иконку по условию theme === "dark" — это дало бы
 * hydration mismatch. Вместо этого рисуем обе иконки, а показываем нужную
 * через CSS-вариант `dark:` — он срабатывает сразу, по классу .dark на <html>.
 *
 * On the server the theme is unknown (it's stored in the browser's localStorage),
 * so we do NOT render the icon conditionally on theme === "dark" — that would cause
 * a hydration mismatch. Instead we render both icons and show the right one
 * via the CSS `dark:` variant — it applies immediately, based on the .dark class on <html>.
 */
export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();

  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label="Toggle light/dark theme"
      title="Light / dark theme"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
    >
      <SunIcon className="hidden dark:block" />
      <MoonIcon className="block dark:hidden" />
    </Button>
  );
}
