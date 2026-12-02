"use client";

import { useTheme } from "next-themes";
import { Toaster as Sonner } from "sonner";

/**
 * Всплывающие уведомления (sonner) — как notices WooCommerce («Товар добавлен в корзину»),
 * только не сдвигают страницу. Тема — из next-themes, позиция — снизу по центру (удобно на телефоне).
 * Вызов из любого клиентского компонента: toast.success("…").
 *
 * Toast notifications (sonner) — like WooCommerce notices ("Product added to cart"),
 * but they don't shift the page. Theme comes from next-themes, position is bottom-center (phone-friendly).
 * Call from any client component: toast.success("…").
 */
export function Toaster() {
  const { resolvedTheme } = useTheme();
  return (
    <Sonner
      theme={resolvedTheme === "light" ? "light" : "dark"}
      position="bottom-center"
      richColors
      closeButton
      toastOptions={{ classNames: { toast: "font-sans" } }}
    />
  );
}
