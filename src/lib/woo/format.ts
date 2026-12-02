import type { Currency } from "./types";

/**
 * Цена из minor units в строку по настройкам валюты магазина — как wc_price():
 * 150000 → "1 500,00 ₾" (разделители и позиция символа из WooCommerce → Настройки).
 * Чистая функция — работает и на сервере, и в клиентском слайдере цены.
 *
 * A price in minor units to a string using the store currency settings — like wc_price():
 * 150000 → "1 500,00 ₾" (separators and symbol position from WooCommerce → Settings).
 * A pure function — works both on the server and in the client-side price slider.
 */
export function formatMoney(minor: number, c: Currency, decimals = true): string {
  const value = minor / 10 ** c.minorUnit;
  const [int, frac] = value.toFixed(decimals ? c.minorUnit : 0).split(".");
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, c.thousandSeparator);
  return `${c.prefix}${frac ? grouped + c.decimalSeparator + frac : grouped}${c.suffix}`;
}

/** minor units → обычные единицы (для URL ?min_price=…). / minor units → major units (for the ?min_price=… URL). */
export function toMajor(minor: number, c: Currency): number {
  return minor / 10 ** c.minorUnit;
}
