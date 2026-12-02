"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";
import type { ComponentProps } from "react";

/**
 * Обёртка над next-themes. Нужна потому, что провайдер использует React Context,
 * а контекст работает только в клиентских компонентах. Сам layout остаётся серверным.
 *
 * ComponentProps<typeof X> — «возьми тип пропсов у компонента X»:
 * не нужно вручную перечислять все опции next-themes.
 *
 * A wrapper around next-themes. Needed because the provider uses React Context,
 * and context only works in client components. The layout itself stays a server component.
 *
 * ComponentProps<typeof X> — "take the props type of component X":
 * no need to list every next-themes option by hand.
 */
export function ThemeProvider(props: ComponentProps<typeof NextThemesProvider>) {
  return <NextThemesProvider {...props} />;
}
